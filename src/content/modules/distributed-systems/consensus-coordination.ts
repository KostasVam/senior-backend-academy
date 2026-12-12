import { code, defineQuestions } from '@/content/define'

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
  {
    id: 'distsys-consensus-004',
    tags: ['quorum', 'cluster-sizing', 'fault-tolerance', 'etcd', 'majority'],
    difficulty: 'foundational',
    format: 'estimation',
    interaction: 'numeric',
    title: 'Members needed to commit after growing a consensus cluster to four',
    prompt:
      'A Raft-based etcd cluster has 3 members. An operator adds a fourth member "for extra safety". All four are full voting members.\n\nHow many members must be up and able to communicate for the cluster to commit a write?',
    unit: 'members',
    expected: 3,
    fullWithinPct: 0,
    explanation:
      'A Raft cluster commits an entry, and elects a leader, only with a **majority of all voting members**: `floor(n / 2) + 1`.\n\n- 3 members: majority 2, so the cluster survives **1** failure.\n- 4 members: majority **3**, so the cluster still survives only **1** failure.\n- 5 members: majority 3, so it survives 2.\n\nThe fourth member therefore adds no fault tolerance. It does make things slightly worse: there are more machines that can fail, every commit waits for one more acknowledgement than with 3 (the third-fastest of four instead of the second-fastest of three), and in a symmetric split into two pairs neither side has a majority, so the cluster stops accepting writes. That is why consensus clusters are run with an odd number of voters.\n\nThe majority rule is not arbitrary. Any two majorities of the same membership share at least one member, which is what prevents two leaders from committing conflicting entries in different halves of a partition.',
    productionImplications:
      'Size consensus clusters at 3 or 5 voters (occasionally 7), and spread them over failure domains so that one zone outage leaves a majority: three zones with one member each, or five members spread 2, 2, 1. Membership changes are themselves risky: adding a member to a cluster that is already degraded raises the majority before the new member has caught up. Add or remove one member at a time, and use non-voting learners (supported by etcd) to let a new member catch up before it starts counting towards the majority.',
    misconceptions: [
      {
        claim: 'More members always make a consensus cluster more fault tolerant.',
        correction: 'Fault tolerance is `floor((n - 1) / 2)`. Going from an odd number to the next even number adds none and raises the majority.',
      },
      {
        claim: 'A 4-member cluster that loses 2 members keeps working with the remaining half.',
        correction: 'Two of four is not a majority. The cluster can serve no writes, and no leader can be elected, until a third member returns.',
      },
    ],
    modelAnswer:
      'Three. The cluster needs a majority of voting members, floor of n over 2 plus 1, so with four that is three. It still tolerates just one failure, the same as with three members, while commits now wait for one more acknowledgement and an even split leaves no majority on either side. So I would go from three straight to five if I wanted to survive two failures, spread over three zones, and add members one at a time, as learners first.',
    followUps: [
      {
        prompt: 'You run 5 voters across 2 availability zones, 3 in zone A and 2 in zone B. What happens when each zone fails, and how would you place them instead?',
        difficulty: 'intermediate',
        keyPoints: [
          'Losing zone B leaves 3 of 5, a majority, so the cluster keeps working',
          'Losing zone A leaves 2 of 5, so writes stop although 40% of members are healthy',
          'With two zones some zone failure always takes out a majority',
          'Use three zones (2, 2, 1 or 1, 1, 1 for three members) so that no single zone holds a majority',
        ],
      },
      {
        prompt: 'Why is it dangerous to add a new voting member to a 3-member cluster when one member is already down?',
        difficulty: 'advanced',
        keyPoints: [
          'The majority becomes 3 of 4 the moment the new member is added',
          'Only 2 old members are up and the new one has not caught up, so commits may stall until it does',
          'If the new member fails to start or is misconfigured, the cluster loses its majority entirely',
          'Remove or replace the failed member first, or add the newcomer as a non-voting learner and promote it when it is current',
        ],
      },
    ],
    prerequisites: ['Majority quorums'],
    versions: [{ tech: 'etcd', range: '3.4+', note: 'Learner (non-voting) members are available from 3.4.' }],
    references: [
      { title: 'etcd documentation: Frequently Asked Questions (cluster size and fault tolerance)', url: 'https://etcd.io/docs/v3.5/faq/', kind: 'official' },
      {
        title: 'In Search of an Understandable Consensus Algorithm, extended version (Ongaro, Ousterhout)',
        url: 'https://raft.github.io/raft.pdf',
        kind: 'paper',
        locator: 'Section 5.2 Leader election; section 6 Cluster membership changes',
      },
    ],
    estimatedSeconds: 45,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'distsys-consensus-005',
    tags: ['lamport-timestamps', 'logical-clocks', 'happens-before', 'causality'],
    difficulty: 'intermediate',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'A receive event stamped with the same time as its send',
    prompt:
      'Several services stamp audit events with the Lamport clock below, then sort events by (timestamp, node id) to build a global order. The order must satisfy the clock condition: if event *a* could have caused event *b*, then `ts(a) < ts(b)`.\n\nA test finds a message whose receive event has the same timestamp as its send event, and because the receiving node has the lower id, the receive is sorted before the send.\n\nSelect the **one line** that causes this.',
    snippet: {
      language: 'java',
      code: code`
        public final class LamportClock {
            private long time = 0;

            /** A local event, such as a write applied on this node. */
            public synchronized long tick() {
                time = time + 1;
                return time;
            }

            /** Called before sending; the result travels with the message. */
            public synchronized long onSend() {
                time = time + 1;
                return time;
            }

            /** Called when a message stamped with senderTime arrives. */
            public synchronized long onReceive(long senderTime) {
                time = Math.max(time, senderTime);
                return time;
            }
        }
      `,
    },
    answer: [18],
    lineNotes: {
      '2': 'Starting at zero is conventional. Any starting value works as long as every event increments the clock.',
      '6': 'Correct: every local event advances the clock, so successive events on one node get increasing timestamps.',
      '12': 'Correct: the send is an event of its own and gets a fresh timestamp, which is carried in the message.',
      '17': 'The method being `synchronized` is right; the clock is shared by all threads of the node, and the update must be atomic.',
    },
    explanation:
      'Lamport\'s rules are:\n\n1. Before each local event, including a send, increment the clock.\n2. On receiving a message stamped `t`, set the clock to `max(local, t)` **and then increment it**, so the receive event is later than both the previous local event and the send.\n\nLine 18 does the first half only. If the receiver\'s clock is at or below the sender\'s timestamp, the receive event gets exactly the sender\'s timestamp: `ts(send) == ts(receive)`. The clock condition requires a strict `<`, because the send happened before the receive. With equal timestamps, the tie-break by node id decides the order and can put the effect before its cause, as the test found.\n\nThe fix is `time = Math.max(time, senderTime) + 1;`.\n\nThe other lines are correct. Note what the repaired clock still does **not** give you: `ts(a) < ts(b)` does not imply that *a* caused *b*; the two events may be concurrent. Lamport timestamps give a total order consistent with causality, not a way to detect concurrency. That needs version vectors.',
    productionImplications:
      'Logical clocks appear in event sourcing, replicated logs, conflict resolution and distributed tracing, usually hidden in a library. Off-by-one errors in them are silent: the order is wrong only for events close together, which is exactly where order matters. Test the clock condition directly with message-passing scenarios. If you combine physical and logical time (hybrid logical clocks), the same rule applies: the receive must produce a value strictly greater than the message timestamp.',
    misconceptions: [
      {
        claim: 'Taking the maximum of the two clocks on receive is enough to respect causality.',
        correction: 'The receive is a new event and must be strictly later than the send. Without the increment the two can get equal timestamps.',
      },
      {
        claim: 'A smaller Lamport timestamp means the event happened first.',
        correction: 'It means the event did not happen causally after the other. The events may be concurrent; only the converse holds.',
      },
    ],
    modelAnswer:
      'Line 18. On receive, a Lamport clock must take the maximum of its own value and the message timestamp and then add one, because receiving is itself an event that comes after the send. Without the increment, a receiver whose clock is behind ends up with exactly the sender\'s timestamp, so the send and receive tie, and the node-id tie-break can put the receive first. The fix is max plus one. Even fixed, the clock only gives an order consistent with causality; it cannot tell me whether two events were concurrent, for that I would need version vectors.',
    followUps: [
      {
        prompt: 'Node A sends a message with timestamp 7 to node B, whose clock is at 12. With the fixed clock, what timestamp does the receive get, and what does that tell you about events on A?',
        difficulty: 'intermediate',
        keyPoints: [
          'max(12, 7) + 1 = 13',
          'The receive is ordered after both the send (7) and B\'s previous event (12)',
          'B\'s events stamped 8 to 12 are ordered after A\'s send although they may be concurrent with it',
          'The total order is consistent with causality but imposes an order on concurrent events',
        ],
      },
      {
        prompt: 'Why do some databases use hybrid logical clocks instead of pure Lamport clocks?',
        difficulty: 'advanced',
        keyPoints: [
          'Pure Lamport values have no relation to real time, so they cannot answer "as of 10:00" queries or bound staleness',
          'Hybrid logical clocks keep a physical component close to wall-clock time plus a logical counter for ties and skew',
          'They preserve the clock condition even when physical clocks disagree',
          'Their usefulness for snapshots still depends on a bound on clock offset',
        ],
      },
    ],
    prerequisites: ['Happens-before relation', 'Message passing'],
    versions: [],
    references: [
      {
        title: 'Time, Clocks, and the Ordering of Events in a Distributed System (Lamport)',
        url: 'https://lamport.azurewebsites.net/pubs/time-clocks.pdf',
        kind: 'paper',
        locator: 'Section 2, implementation rules IR1 and IR2',
      },
      { title: 'Designing Data-Intensive Applications (Kleppmann)', kind: 'book', locator: 'Chapter 9, Lamport timestamps' },
    ],
    estimatedSeconds: 75,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'distsys-consensus-006',
    tags: ['version-vectors', 'vector-clocks', 'concurrency-detection', 'causality'],
    difficulty: 'intermediate',
    format: 'predict-output',
    interaction: 'single',
    title: 'Comparing four version vectors',
    prompt:
      'A replicated store attaches a version vector to each version of a key, with one counter per replica. A missing replica entry counts as 0.\n\nWhat does this program print?',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'python',
        code: code`
          def compare(a, b):
              nodes = a.keys() | b.keys()
              a_le_b = all(a.get(n, 0) <= b.get(n, 0) for n in nodes)
              b_le_a = all(b.get(n, 0) <= a.get(n, 0) for n in nodes)
              if a_le_b and b_le_a:
                  return "equal"
              if a_le_b:
                  return "before"
              if b_le_a:
                  return "after"
              return "concurrent"


          v1 = {"A": 2, "B": 0, "C": 1}
          v2 = {"A": 2, "B": 1, "C": 1}
          v3 = {"A": 1, "C": 2}
          v4 = {"A": 3, "B": 1, "C": 2}

          print("v1 vs v2:", compare(v1, v2))
          print("v2 vs v3:", compare(v2, v3))
          print("v3 vs v4:", compare(v3, v4))
          print("v4 vs v1:", compare(v4, v1))
        `,
        expectedOutput: 'v1 vs v2: before\nv2 vs v3: concurrent\nv3 vs v4: before\nv4 vs v1: after\n',
      },
    ],
    options: [
      {
        id: 'correct',
        text: '`before`, `concurrent`, `before`, `after`',
        rationale:
          'Correct. v1 is at or below v2 everywhere and lower for B. v2 is ahead on A and B, v3 on C, so neither dominates. v4 dominates both v3 and v1.',
      },
      {
        id: 'v3-before',
        text: '`before`, `after`, `before`, `after`',
        rationale:
          'This is what comparing the sums of the entries would give (v2 sums to 4, v3 to 3). But v2 is smaller on C (1 against 2), and a vector dominates only if it is at least as large in every entry, so v2 and v3 are concurrent.',
      },
      {
        id: 'missing-b',
        text: '`before`, `concurrent`, `concurrent`, `after`',
        rationale:
          'v3 has no entry for B, which counts as 0. v4 is then at least as large in every entry (3 > 1, 1 > 0, 2 = 2), so v3 comes before v4.',
      },
      {
        id: 'reversed',
        text: '`after`, `concurrent`, `after`, `before`',
        rationale:
          'This reads the result from the second argument\'s point of view. `compare(a, b)` returns `"before"` when every entry of `a` is at or below `b`, that is, when `a` is the ancestor, which is the case for v1 against v2.',
      },
      {
        id: 'v1-concurrent',
        text: '`concurrent`, `concurrent`, `before`, `after`',
        rationale:
          'v1 and v2 are equal on A and C and v2 is ahead on B. Equal entries do not create concurrency; v1 is simply an ancestor of v2.',
      },
    ],
    answer: 'correct',
    explanation:
      'Version vectors are compared **entry by entry**. For vectors *a* and *b*:\n\n- *a* is **before** *b* if every entry of *a* is less than or equal to the matching entry of *b*, and at least one is strictly less. *b* then descends from *a*: it was written by someone who had seen *a*.\n- *a* is **after** *b* in the mirror case.\n- If each vector is ahead in some entry, they are **concurrent**: neither writer had seen the other\'s version.\n\nWorking through the pairs (missing entries as 0):\n\n- v1 `(2, 0, 1)` against v2 `(2, 1, 1)`: v1 is lower on B, equal elsewhere: **before**.\n- v2 `(2, 1, 1)` against v3 `(1, 0, 2)`: v2 is ahead on A and B, v3 on C: **concurrent**.\n- v3 `(1, 0, 2)` against v4 `(3, 1, 2)`: v4 is at least as large everywhere: **before**.\n- v4 against v1 `(2, 0, 1)`: v4 is larger everywhere: **after**.\n\nThe outcome that matters operationally is the concurrent one. A store seeing v2 and v3 must keep both versions (siblings) or merge them, because discarding either loses a write that nobody had seen. v4 shows what a merge looks like: a version whose vector dominates both, here written after the merged value was produced and replica A incremented its entry.',
    productionImplications:
      'Stores that track causality this way return siblings to the reader on a concurrent conflict and expect the application to merge, then write back with the merged context. Clients that ignore the context they read and write "blind" create concurrent versions on every write, and sibling counts grow without limit. Monitor sibling counts per key, always round-trip the version context the store returns, and prefer data types with a defined merge where they fit.',
    misconceptions: [
      {
        claim: 'A vector with larger numbers is newer.',
        correction: 'Only entry-by-entry dominance shows descent. Vectors with larger sums can still be concurrent with, or even older than, a vector with a smaller sum.',
      },
      {
        claim: 'Version vectors are needed to order writes; Lamport timestamps would do the same.',
        correction: 'Lamport timestamps order all events but cannot distinguish concurrent from causally ordered ones. Version vectors detect concurrency, which is the case that needs handling.',
      },
    ],
    modelAnswer:
      'It prints before, concurrent, before, after. Version vectors are compared entry by entry, with missing entries as zero. v1 is at most v2 everywhere and smaller on B, so it is before. v2 is ahead on A and B but v3 is ahead on C, so neither dominates: concurrent, and a store must keep both or merge them. v4 is at least as large as v3 and v1 in every entry, so v3 is before v4 and v4 is after v1. Comparing totals would get the second line wrong, which is the whole point of having one counter per replica.',
    followUps: [
      {
        prompt: 'A client reads siblings v2 and v3, merges them, and writes through replica B. What vector should the new version carry?',
        difficulty: 'intermediate',
        keyPoints: [
          'Take the entry-wise maximum of the vectors it read: (2, 1, 2)',
          'Replica B increments its own entry for the new write: (2, 2, 2)',
          'The result dominates both siblings, so they can be discarded',
          'If the client omits the context, the write looks concurrent with both and adds a third sibling',
        ],
      },
      {
        prompt: 'Why do production systems use one entry per replica rather than one per client, and what goes wrong with per-replica entries?',
        difficulty: 'advanced',
        keyPoints: [
          'Per-client entries grow with the number of clients, which is unbounded',
          'Per-replica entries stay small, but two clients writing concurrently through the same replica can be mistaken for a sequence unless the replica uses the client\'s context',
          'Dotted version vectors fix that by tagging each write with its own dot',
          'Pruning old entries trades size against occasional false concurrency',
        ],
      },
    ],
    prerequisites: ['Happens-before relation', 'Replication with several writers'],
    versions: [],
    references: [
      { title: 'Designing Data-Intensive Applications (Kleppmann)', kind: 'book', locator: 'Chapter 5, Detecting Concurrent Writes; Version vectors' },
      {
        title: 'Dynamo: Amazon\'s Highly Available Key-value Store (DeCandia et al.)',
        kind: 'paper',
        locator: 'SOSP 2007, section 4.4 Data Versioning',
      },
    ],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'distsys-consensus-007',
    tags: ['raft', 'leader-election', 'terms', 'commit-index'],
    difficulty: 'advanced',
    format: 'order-steps',
    interaction: 'ordering',
    title: 'A Raft follower taking over after its leader crashes',
    prompt:
      'In a five-node Raft cluster the leader crashes. Follower F is the first whose election timer fires, and it wins the election.\n\nPut the events in order, from the crash until F can safely treat every entry in its log as committed.',
    items: [
      { id: 'timeout', text: 'F receives no AppendEntries from the leader within its randomised election timeout.' },
      { id: 'candidate', text: 'F increments its current term, becomes a candidate and votes for itself.' },
      { id: 'request', text: 'F sends RequestVote, carrying the index and term of its last log entry, to the other servers.' },
      { id: 'grant', text: 'Servers that have not yet voted in this term grant their vote if F\'s log is at least as up to date as their own.' },
      { id: 'lead', text: 'With votes from a majority, F becomes leader and sends AppendEntries to every server to assert its leadership.' },
      { id: 'noop', text: 'A no-op entry from F\'s new term is stored on a majority, so F advances its commit index to it, committing every earlier entry as well.' },
    ],
    order: ['timeout', 'candidate', 'request', 'grant', 'lead', 'noop'],
    explanation:
      '1. **Timeout.** Followers detect a missing leader only by silence. Timeouts are randomised so that usually one follower wakes first and wins before others start competing elections.\n2. **Candidate.** F starts a new term, which makes any message from the old leader\'s term stale, and votes for itself. The new term and vote are persisted before F asks anyone else.\n3. **RequestVote** carries F\'s last log index and term, because voters need them for the next step.\n4. **Grant.** A server votes at most once per term, and only for a candidate whose log is at least as up to date (higher last term, or same last term and at least as long). Any committed entry is on a majority, which overlaps with any majority of voters, so a candidate missing a committed entry cannot win. This is the leader completeness property.\n5. **Lead.** On winning, F immediately sends AppendEntries (heartbeats) so other followers reset their timers instead of starting elections of their own, and it begins repairing followers\' logs.\n6. **Commit through the current term.** Raft lets a leader count replicas to commit only entries **from its own term**. Entries left over from earlier terms are committed indirectly, when an entry of the current term after them is committed. Counting replicas of an old-term entry is unsafe: the paper\'s Figure 8 shows such an entry being overwritten after appearing on a majority. So a new leader appends a no-op at the start of its term; once that is on a majority, everything before it is committed, and the leader knows its commit index is up to date, which it also needs before serving linearizable reads.',
    productionImplications:
      'Leader failover time is roughly the election timeout plus one or two round trips plus the time to commit the first entry; tuning the timeout trades failover speed against spurious elections on a slow network or during long pauses. Watch leader-change counts and term numbers: frequent elections usually point to disk latency (fsync stalls) or network jitter, not to crashed nodes. Clients see writes stall for the duration and must retry with idempotent requests, because writes in flight at the crash have unknown outcomes.',
    misconceptions: [
      {
        claim: 'A new leader can mark an entry from an earlier term committed as soon as it sees it on a majority.',
        correction: 'Not by counting replicas. Old-term entries become committed only when an entry from the current term after them is committed; otherwise they could still be overwritten.',
      },
      {
        claim: 'Any follower can win an election by being the first to time out.',
        correction: 'Voters refuse candidates whose logs are less up to date than their own, so a follower that missed committed entries cannot gather a majority.',
      },
    ],
    modelAnswer:
      'F notices the leader is gone only because its randomised election timer fires without a heartbeat. It increments the term, becomes a candidate, votes for itself and sends RequestVote with its last log index and term. Each server votes once per term, and only if F\'s log is at least as up to date as its own, which guarantees the winner has every committed entry. With a majority F becomes leader and immediately sends AppendEntries so nobody else starts an election. Finally it gets a no-op from its own term onto a majority, because Raft only commits old-term entries indirectly through a current-term entry; once that no-op is committed, F\'s whole log up to it is committed and its commit index is current, which it needs before serving linearizable reads.',
    followUps: [
      {
        prompt: 'Two followers time out at almost the same moment and split the vote, so neither gets a majority. What happens next, and why does it not repeat for ever?',
        difficulty: 'advanced',
        keyPoints: [
          'Neither becomes leader; each times out again and starts a new election with a higher term',
          'Election timeouts are re-randomised each time, so one candidate usually starts clearly earlier',
          'A candidate that sees a message with an equal or higher term from a legitimate leader steps down',
          'Liveness is probabilistic; the timeout range must be large compared with the round-trip time',
        ],
      },
      {
        prompt: 'A follower that was partitioned away keeps timing out and incrementing its term. When it rejoins, it disrupts the working leader. How do Raft implementations prevent this?',
        difficulty: 'expert',
        keyPoints: [
          'Its high term forces the current leader to step down when they exchange messages, triggering an unnecessary election',
          'Pre-vote: a node first asks whether it could win, without incrementing its term, and only proceeds if a majority agrees',
          'Servers that have heard from a current leader recently ignore RequestVote (leader stickiness / check quorum)',
          'etcd\'s Raft library implements pre-vote and check-quorum as options',
        ],
      },
    ],
    prerequisites: ['Replicated logs', 'Majority quorums'],
    versions: [],
    references: [
      {
        title: 'In Search of an Understandable Consensus Algorithm, extended version (Ongaro, Ousterhout)',
        url: 'https://raft.github.io/raft.pdf',
        kind: 'paper',
        locator: 'Sections 5.2, 5.4.1, 5.4.2 (Figure 8) and 8',
      },
      { title: 'Raft consensus algorithm website', url: 'https://raft.github.io/', kind: 'official' },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'distsys-consensus-008',
    tags: ['distributed-locking', 'leases', 'fencing-tokens', 'process-pauses', 'failure-detection'],
    difficulty: 'expert',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'A lease holder that pauses for longer than its lease',
    prompt:
      'Workers coordinate through a lock service that grants **leases** of 10 seconds. A worker holding the lease for a nightly report starts writing the report file to shared storage, then stops for 15 seconds in a garbage-collection pause. Meanwhile its lease expires, a second worker acquires the lease and writes its own version of the report. The first worker then resumes and completes its write.\n\nSelect all statements that are correct.',
    options: [
      {
        id: 'check-before-write',
        text: 'Checking, immediately before each write, that the lease has not yet expired does not make the scheme safe.',
        rationale:
          'Correct. A pause or network delay can occur between the check and the moment storage applies the write. The client cannot close that window by itself.',
      },
      {
        id: 'fencing',
        text: 'A number that increases with every grant, with storage rejecting writes below the highest number it has seen, causes the first worker\'s late write to be rejected.',
        rationale:
          'Correct. That is a fencing token. The second worker\'s write raised the highest seen number, so the first worker\'s older token fails the check, however late it arrives.',
      },
      {
        id: 'zk-token',
        text: 'With ZooKeeper as the lock service, the zxid or the version of the lock znode can serve as that increasing number.',
        rationale:
          'Correct. Both increase monotonically with each change, so a later lock acquisition carries a larger value than an earlier one.',
      },
      {
        id: 'consensus-enough',
        text: 'Moving the lock from a single Redis instance to a consensus-based service such as etcd or ZooKeeper removes the need for any check at the storage side.',
        rationale:
          'Consensus makes the lock service itself correct: it never grants two leases at once. It cannot stop a paused former holder from acting after its lease has expired, which is a problem at the resource.',
      },
      {
        id: 'longer-lease',
        text: 'Making the lease longer than the longest garbage-collection pause seen in production makes the scheme safe.',
        rationale:
          'Pauses have no hard upper bound, and pauses are not the only cause: network delays, swapping, a suspended virtual machine or a stopped process do the same. A longer lease also slows recovery when a holder really dies.',
      },
      {
        id: 'phi',
        text: 'A phi-accrual failure detector lets the lock service tell that the worker is paused rather than crashed, so it can keep the lease alive.',
        rationale:
          'An accrual detector outputs a suspicion level from heartbeat arrival times. It cannot tell a paused process from a crashed or partitioned one; nothing observed from outside can.',
      },
    ],
    answer: ['check-before-write', 'fencing', 'zk-token'],
    explanation:
      'A lease is a lock with a timeout, and timeouts in an asynchronous system are guesses. The lock service is right that the first worker\'s lease expired; the first worker is wrong in believing it still holds it, and **it cannot find out in time**, because it was not running.\n\n**Why client-side checks do not help.** Whatever the worker checks, a pause can happen right after the check, or the write can sit in a network buffer. The decision to accept the write is made at the storage, so only the storage can make it safely.\n\n**Fencing tokens.** The lock service returns a number that increases with every grant. Every write to the protected resource carries it, and the resource rejects tokens lower than the highest it has accepted. In the scenario the second worker writes with token 34, the first worker resumes with token 33 and is refused. Consensus-based services provide suitable numbers: ZooKeeper\'s zxid or znode version, or the revision at which an etcd key was created. A lock built without a monotonic number cannot be fenced.\n\n**What does not help.**\n- A consensus-based lock service is necessary for a correct lock, but the danger here is a client acting on stale beliefs, which no lock service can prevent.\n- A longer lease shrinks the probability and lengthens recovery after real crashes; it does not remove the race.\n- No failure detector can distinguish "slow" from "dead" in an asynchronous network. That impossibility is why leases exist in the first place.\n\nThe cost of fencing is that the resource must participate: it must store the highest token and check it atomically with the write (a conditional write, a compare-and-set, a column checked in the `UPDATE`). If the resource cannot do that, make the operation itself idempotent or safe to repeat, and treat the lock as an efficiency measure only.',
    productionImplications:
      'Classify each lock: is it for **efficiency** (avoiding duplicate work, where an occasional double execution costs only compute) or for **correctness** (where two holders corrupt data)? Efficiency locks can be simple and lease-based. Correctness locks need fencing at the resource, or a design in which the protected write is itself a conditional update in a database that can check a version. Log the token with every protected write so that incidents can be reconstructed, and alert on rejected stale tokens, since they show pauses or partitions that would otherwise have corrupted data silently.',
    misconceptions: [
      {
        claim: 'A distributed lock guarantees that only one process acts on the resource at a time.',
        correction: 'It guarantees that the lock service grants it to one process at a time. A paused or partitioned former holder can still act; only the resource can stop it.',
      },
      {
        claim: 'Garbage-collection pauses are short enough to ignore with a generous lease.',
        correction: 'Pauses, swapping, virtual-machine suspension and network delays have no reliable upper bound, so no lease length is safe by itself.',
      },
    ],
    modelAnswer:
      'The first three are right. Checking the lease just before writing does not help, because the pause can happen between the check and the write landing. What works is a fencing token: the lock service hands out a number that grows with every grant, every write carries it, and the storage refuses anything lower than the highest it has accepted, so the paused worker\'s late write is rejected. With ZooKeeper the zxid or the znode version serves as that number. Using a consensus-based lock service does not remove the need, because the problem is a stale client, not a wrong lock service. A longer lease only makes it rarer, and no failure detector can tell paused from dead. If the storage cannot check tokens, I would treat the lock as an optimisation and make the write itself safe to repeat.',
    followUps: [
      {
        prompt: 'The protected resource is a PostgreSQL table. How do you implement the fencing check?',
        difficulty: 'advanced',
        keyPoints: [
          'Store the highest accepted token per resource, for example a column on the row or a separate table',
          'Write with a conditional statement: `UPDATE ... SET ..., fence = :token WHERE id = :id AND fence <= :token` (or `<` for strictly new holders)',
          'Check the affected row count; zero means a newer holder exists and the worker must stop',
          'The check and the write are atomic because they are one statement in one transaction',
        ],
      },
      {
        prompt: 'The report goes to an object store that offers no token check. What can you still do?',
        difficulty: 'expert',
        keyPoints: [
          'Use a conditional write the store does support, such as create-if-absent or match on the object\'s version or ETag',
          'Write to a unique, token-named object and publish it by an atomic pointer update in a store that can check tokens',
          'Make the output deterministic so a duplicate write produces the same content',
          'Otherwise accept the lock as best effort and detect conflicts afterwards',
        ],
      },
    ],
    prerequisites: ['Leases and timeouts', 'Process pauses', 'Consensus-based coordination services'],
    versions: [],
    references: [
      { title: 'Martin Kleppmann: How to do distributed locking', url: 'https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html', kind: 'article' },
      { title: 'Designing Data-Intensive Applications (Kleppmann)', kind: 'book', locator: 'Chapter 8, Process Pauses; The leader and the lock; Fencing tokens' },
      {
        title: 'Leases: An Efficient Fault-Tolerant Mechanism for Distributed File Cache Consistency (Gray, Cheriton)',
        kind: 'paper',
        locator: 'Proceedings of the 12th ACM Symposium on Operating Systems Principles, 1989',
      },
    ],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07', fingerprint: '41d7181f22841318', limitations: 'Options reworded to remove answer cues on 2026-12-07; the reworded options were checked against Kleppmann, How to do distributed locking (fencing tokens, check-before-write race, ZooKeeper zxid).' },
  },
  {
    id: 'distsys-consensus-009',
    tags: ['vector-clocks', 'lamport-clocks', 'clock-skew', 'last-write-wins', 'conflict-detection'],
    difficulty: 'advanced',
    format: 'open-ended',
    interaction: 'open',
    title: 'Replacing timestamps in a multi-writer profile store',
    prompt: [
      'A fictional profile service runs in three regions. Each region accepts writes to any user profile and replicates them asynchronously to the others; replication between regions lags by up to a minute. A write replaces the whole profile. Today each write carries the wall-clock time of the server that accepted it, and every replica keeps the write with the larger timestamp. Support reports that edits sometimes vanish: a user changes a phone number in one region and an address in another a few seconds apart, and afterwards only one change is visible.',
      '',
      '1. Explain why ordering by physical timestamps loses these edits, even with clocks synchronised by NTP.',
      '2. A colleague proposes Lamport clocks instead. Explain what they fix and why they still cannot tell you that two edits conflict.',
      '3. Explain how vector clocks detect the conflict, and what they cost in this design.',
    ].join('\n'),
    rubric: [
      { id: 'concurrency-defined', text: 'Defines the problem as causality, not time: two writes are concurrent when neither could have seen the other, and concurrent writes need reconciliation rather than a winner', weight: 3, level: 'must' },
      { id: 'skew', text: 'Explains that physical clocks on different machines differ by skew and are corrected in steps, so a write that causally follows another can carry a smaller timestamp and be discarded', weight: 2, level: 'must' },
      { id: 'lww-hides', text: 'Explains that a timestamp rule always produces a winner, so even perfectly synchronised clocks silently discard one of two concurrent writes', weight: 3, level: 'must' },
      { id: 'lamport-one-way', text: 'States the Lamport clock condition correctly: if a happened before b then L(a) < L(b), but a smaller Lamport value does not imply happened-before, so concurrency cannot be detected', weight: 3, level: 'must' },
      { id: 'vector-rule', text: 'Explains the vector clock comparison: entry-wise less than or equal and different means before; incomparable vectors mean concurrent, and both versions are kept as siblings', weight: 2, level: 'senior' },
      { id: 'vector-cost', text: 'Names the costs: one entry per writer (here per region) in every stored version and message, siblings that the application must merge, and pruning that can misclassify events if done carelessly', weight: 2, level: 'senior' },
      { id: 'merge-rule', text: 'Proposes a merge for this data: field-level merge of a profile (phone and address both survive) or a user decision when the same field changed, then a write whose clock dominates both', weight: 1, level: 'staff' },
      { id: 'alternatives', text: 'Mentions alternatives with their trade-offs: per-field last-write-wins (an LWW map) fixes this symptom because the edits touch different fields, but still silently drops one of two concurrent edits to the same field; a single home region per user with a version number; or other CRDTs', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Says better NTP or GPS clocks would fix it',
      'Claims Lamport clocks detect conflicts because concurrent events get equal values',
      'Proposes keeping one entry per client or per request in the vector without discussing its growth',
      'Resolves vector clock siblings by picking the one with the larger sum of entries',
    ],
    explanation: [
      '**1. Physical timestamps.** The replicas order writes by readings of different clocks. NTP keeps them close, typically within milliseconds, but never equal, and corrections can step a clock. A write that was made after seeing another one can therefore carry an earlier timestamp and lose. The deeper problem remains with perfect clocks: the two edits were a few seconds apart, well within the replication lag of up to a minute, so each was made in its region without the other having arrived. They are **concurrent**, and a rule that keeps the larger timestamp always picks one and silently discards the other.',
      '',
      '**2. Lamport clocks.** A Lamport clock is one counter per node, incremented at each event and raised above any received value. It guarantees Lamport\'s clock condition: if `a` happened before `b`, then `L(a) < L(b)`. That fixes the causality inversion that skew causes. But the converse does not hold: `L(a) < L(b)` is also true for many concurrent pairs, as Lamport notes in the 1978 paper. A total order by Lamport value and node id is consistent with causality and still picks a winner between concurrent writes, so the lost edit stays lost.',
      '',
      '**3. Vector clocks.** Each version carries one counter per region. A region increments its own entry when it accepts a write. When a replicated write arrives, the replica compares vectors: if the incoming vector dominates the stored one, the incoming version replaces it; if the stored one dominates, the incoming write is dropped; if neither does, the writes are concurrent (Mattern 1989, Theorem 10) and both versions are kept as siblings, each with its own vector. Only the merge write, which combines the siblings (here: field by field), takes the entry-wise maximum of their vectors plus its own increment, so it dominates both.',
      '',
      '**Costs.** Every stored version and every replication message carries one entry per writer; with three regions that is small, with one entry per client it grows without bound. Reads may return siblings, so every client or the service needs a merge rule. Pruning old entries to bound the size can make a dominated version look concurrent or the reverse.',
      '',
      '**A cheaper fix for this symptom.** The two lost edits touch different fields, so last-write-wins per field (an LWW map, a simple CRDT) would keep both without vector clocks. It still silently drops one of two concurrent edits to the same field; vector clocks are what detect that case so it can be merged or shown to the user.',
    ].join('\n'),
    productionImplications:
      'Before choosing last-write-wins, ask whether losing a concurrent write is acceptable for the data; for profiles, carts and documents it usually is not. Track siblings created and merged as a metric, because a sudden rise points to clock or replication problems. Keep vectors per replica, not per client, and treat any pruning as a correctness change.',
    misconceptions: [
      {
        claim: 'With well-synchronised clocks, last-write-wins by timestamp is safe.',
        correction:
          'Synchronisation reduces causality inversions but cannot help with concurrent writes: a timestamp rule always picks one of them and discards the other without telling anyone.',
      },
      {
        claim: 'If Lamport clock L(a) is smaller than L(b), then a happened before b.',
        correction:
          'Only the reverse implication holds. Concurrent events can have any relative Lamport values, so a Lamport clock cannot show that two writes conflict.',
      },
    ],
    modelAnswer:
      'The edits vanish because the replicas pick a winner by wall-clock time, and that is wrong for two reasons. Clocks on different servers are never exactly equal, so a later write can carry a smaller timestamp and lose. More fundamentally, these two edits are concurrent: neither region had seen the other edit, so there is no correct winner, and any timestamp rule silently drops one. Lamport clocks fix the first problem only: if one write happened before another, its Lamport value is smaller, but a smaller value does not mean it came first, so concurrent writes still look ordered and one is still dropped. Vector clocks keep one counter per region. Comparing them entry by entry tells me whether one write supersedes the other or whether neither does; in the second case I keep both as siblings and merge them, here field by field, so both the phone and the address survive. The cost is an entry per region on every version and message, siblings that the application must merge, and care with pruning. With three regions that cost is small; if it grew, I would consider a home region per user or CRDTs instead.',
    followUps: [
      {
        prompt: 'The same user changes the phone number in two regions within a second. How should the merge handle that, and what does the merged version\'s clock look like?',
        difficulty: 'advanced',
        keyPoints: [
          'Same field changed concurrently: no automatic answer from the clocks; apply a domain rule or ask the user',
          'Keep both values until resolved rather than picking by timestamp',
          'The merged write takes the entry-wise maximum of both clocks and increments the writing region\'s entry, so it dominates both siblings',
          'Once replicated, the merged version supersedes both siblings everywhere',
        ],
        modelAnswer:
          'For the same field the clocks only tell me the edits conflict; they cannot tell me which value is right. I would keep both and either apply a rule the business accepts, for example the value confirmed by SMS, or ask the user. The resolved write gets the entry-wise maximum of the two clocks plus one in the region that writes it, so it dominates both siblings and replaces them on every replica.',
      },
      {
        prompt: 'A teammate wants one vector entry per mobile client instead of per region, to track edits made offline. What happens, and what would you do?',
        difficulty: 'expert',
        keyPoints: [
          'Vectors grow with the number of clients ever seen, which is unbounded',
          'Pruning entries to bound size can turn a dominated version into an apparent conflict or hide a real one',
          'Alternatives: version vectors per replica with clients writing through a replica, dotted version vectors, or CRDTs for the profile fields',
          'State which anomaly pruning may introduce and whether it is acceptable',
        ],
        modelAnswer:
          'The vectors would grow with every client that ever wrote, without bound, and every version and message carries them. Bounding them by pruning old entries is possible but changes correctness: a version can look concurrent when it was superseded, creating spurious siblings, or the reverse, losing a write. I would keep vectors per replica and have clients write through a replica, or use a structure designed for many writers such as dotted version vectors, or make the profile fields CRDTs so that offline edits merge without comparing clocks at all.',
      },
    ],
    prerequisites: ['Replication', 'Happened-before relation', 'Last-write-wins'],
    versions: [],
    references: [
      { title: 'Time, Clocks, and the Ordering of Events in a Distributed System (Lamport, 1978)', url: 'https://lamport.azurewebsites.net/pubs/time-clocks.pdf', kind: 'paper' },
      { title: 'Virtual Time and Global States of Distributed Systems (Mattern, 1989)', url: 'https://www.vs.inf.ethz.ch/publ/papers/VirtTimeGlobStates.pdf', kind: 'paper' },
      { title: 'Dynamo: Amazon\'s Highly Available Key-value Store (DeCandia et al., 2007)', kind: 'paper', locator: 'Section 4.4, Data Versioning' },
    ],
    estimatedSeconds: 540,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['rubric', 'explanation', 'references', 'claims'],
      limitations: 'Checked by an independent model against the Java SE 21 API and JLS 17.4, the Python asyncio docs, and Lamport 1978 and Mattern; the Java demos were re-run on JDK 21. Findings applied and re-reviewed. No human expert review.',
      fingerprint: '7029535ffa663a6b',
    },
  },
  {
    id: 'distsys-consensus-010',
    tags: ['leases', 'fencing-tokens', 'idempotency', 'process-pause', 'leader-election'],
    difficulty: 'advanced',
    format: 'open-ended',
    interaction: 'open',
    title: 'Two settlement files and a double payout from one elected leader',
    prompt: [
      'A fictional marketplace runs three replicas of a settlement service. One replica is the leader, elected through a lease in a coordination service: the lease lasts 15 seconds and the leader renews it every 5 seconds. Each night the leader computes the payouts for the day, writes `settlements/2026-12-11.csv` to an object store, and then calls an external payout provider\'s API once per merchant.',
      '',
      'Last night the object store ended up with a file whose totals do not match the payouts that were made, and 212 merchants were paid twice. The leader\'s JVM logged a 41-second stop-the-world GC pause at 02:00:07. The coordination service logged that replica B was granted the lease at 02:00:23. Renewals from replica A had succeeded until 02:00:05.',
      '',
      '1. Explain, step by step, how both of these happened although the lease was renewed every 5 seconds and the job checked "am I still the leader?" at the start of the run, before computing the payouts.',
      '2. Propose changes so that a paused former leader cannot overwrite the file or pay a merchant twice. The payout provider does not understand fencing tokens.',
      '3. Say what the lease is still good for after your changes.',
    ].join('\n'),
    rubric: [
      { id: 'pause-gap', text: 'Explains that the pause started after a successful renewal and the leadership check at the start of the run, so the check was true when it ran and the writes landed after the lease had expired: the gap between check and write; checking again before each write would shrink the window but not close it', weight: 3, level: 'must' },
      { id: 'renewal-in-process', text: 'Explains that renewing more often cannot help, because renewal runs in the paused process; a pause has no upper bound', weight: 2, level: 'must' },
      { id: 'fence-at-resource', text: 'Proposes a monotonic fencing token (incremented on every grant) that the resource itself checks atomically with the write, rejecting tokens lower than the largest it has accepted', weight: 3, level: 'must' },
      { id: 'idempotency-key', text: 'For the payout API, which cannot check tokens, proposes an idempotency key per business operation (for example merchant and settlement day), not per token or per attempt, so B\'s retry of the same payout is recognised', weight: 3, level: 'must' },
      { id: 'file-write', text: 'For the file, proposes a conditional write or a write through a component that checks the token (or a token-stamped object name plus an atomic pointer), and notes that an unconditional overwrite cannot be fenced', weight: 2, level: 'senior' },
      { id: 'lost-lease-handling', text: 'Treats a rejected write as "lease lost": stop the run, do not retry with the old token, alert', weight: 1, level: 'senior' },
      { id: 'lease-value', text: 'States what the lease still buys: one active leader in the normal case, bounded failover after a crash, and less wasted work; safety comes from the fence and the idempotency key', weight: 2, level: 'senior' },
      { id: 'token-source', text: 'Names a real token source and how it is passed: a coordination-service version or zxid, a Chubby-style sequencer, or a counter incremented in the same atomic grant', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Proposes a longer lease or more frequent renewal as the fix',
      'Proposes checking leadership again just before each write as the fix',
      'Uses the holder name or a random lease id as the fencing token',
      'Builds the payout idempotency key from the fencing token or a request id generated per attempt',
      'Claims that consensus in the coordination service prevents two leaders from writing',
    ],
    explanation: [
      '**1. How it happened.** A renewed at 02:00:05 and its lease then ran until 02:00:20. At 02:00:07 a 41-second pause started, after A had checked at the start of the run that it was the leader and before its writes went out. While A was paused it could not renew, so the lease expired at 02:00:20 and B was granted it at 02:00:23. B computed today\'s file and paid every merchant. At 02:00:48 A resumed on the next line of code, still believing it was the leader, overwrote the file with the totals it had computed before the pause, and sent its payouts without checking again. Every check A made was true when it ran; what it could not see was the time between the check and the write. Checking before each payout would have stopped most of them after the pause, but not a write that was already in flight or issued just after a successful check, so it narrows the gap without closing it. Renewing every second would not change this, because renewal is code in the paused process (Kleppmann: "You cannot fix this problem by inserting a check on the lock expiry just before writing back to storage").',
      '',
      '**2. Fencing where the resource can check, idempotency where it cannot.**',
      '',
      '- The coordination service hands out a token that grows with every grant: a version or zxid, or a counter incremented in the grant. A uses 17, B uses 18.',
      '- **File.** The write must be conditional on the token in the component that applies it. Options: a conditional write in the object store, keyed on what it last saw; a small metadata service that keeps the largest token per settlement day and refuses lower ones; or writing `settlements/2026-12-11.token-18.csv` and switching a pointer with a conditional update that refuses a lower token. An unconditional PUT cannot be fenced.',
      '- **Payout API.** The provider does not check tokens, so the fence cannot reach it. Each payout carries an idempotency key for the business operation, `payout:<merchant>:2026-12-11`. B and the resumed A send the same key, and the provider executes it once. A key derived from the token (17 against 18) or a fresh id per attempt would let both through.',
      '- A rejected write means the lease is lost: A stops the run and alerts instead of retrying.',
      '',
      '**3. What the lease is for.** It keeps one replica working in the normal case and lets another take over within about 15 seconds of a crash, so no work is wasted and nothing waits for a human. Safety no longer depends on it: the fence and the idempotency key hold even when two replicas believe they lead. Chubby\'s paper draws the same line: servers should check a sequencer, and lock-delay is "an imperfect but easier mechanism" for servers that cannot.',
    ].join('\n'),
    productionImplications:
      'For each resource a leader touches, write down what rejects a late write from a former leader. Where the answer is nothing, add a conditional write keyed on a fencing token or an idempotency key for the business operation. Alert on GC pauses longer than a third of the lease, and on writes rejected for a stale token: both mean two replicas believed they led.',
    misconceptions: [
      {
        claim: 'If the leader renews its lease often enough and checks it before every write, two leaders can never write.',
        correction:
          'Renewal and the check run in the leader\'s own process, before any pause. A pause after the check lets a write land after the lease expired and a new leader wrote.',
      },
      {
        claim: 'A fencing token also protects calls to external APIs.',
        correction:
          'Only resources that compare the token are protected. An external API that ignores it needs an idempotency key for the business operation.',
      },
    ],
    modelAnswer:
      'Replica A renewed at 02:00:05, checked once at the start of the run that it was the leader, and then stopped for 41 seconds in a GC pause. It could not renew while paused, so its lease ended at 02:00:20 and B became leader at 02:00:23, wrote today\'s file and paid everyone. When A resumed it carried on from the next line, overwrote the file with its stale totals and sent its payouts. Every check A made was true when it ran; the pause sat between the check and the write, and renewing more often would not help because renewal runs in the same paused process. I would fence the file: every grant increments a token, and the write goes through a conditional write or a small service that refuses a token lower than the largest it has accepted, so A\'s 17 loses to B\'s 18. The payout provider cannot check tokens, so each payout carries an idempotency key built from the merchant and the settlement day; B and A send the same key and the provider pays once. A rejected write tells A it has lost the lease, so it stops and alerts. The lease still gives fast failover and one active leader in the normal case; correctness now comes from the fence and the key.',
    followUps: [
      {
        prompt: 'Why would `payout:<merchant>:<attempt-id>` be the wrong idempotency key, even though it is unique per request?',
        difficulty: 'intermediate',
        keyPoints: [
          'The duplicate comes from a different process making a different attempt',
          'A per-attempt key differs between A and B, so the provider sees two operations',
          'The key must identify the business operation, which both attempts share',
        ],
        modelAnswer:
          'The two payouts come from different attempts, one by A and one by B, so a per-attempt key differs and the provider treats them as two operations. The key must name the business operation both attempts share, here the merchant and the settlement day, so the second one is recognised as a repeat.',
      },
      {
        prompt: 'The object store offers no conditional write. What can you still do for the settlement file?',
        difficulty: 'advanced',
        keyPoints: [
          'Write each run under a name that includes the token, never overwrite in place',
          'Publish the current file through a pointer kept in a store that supports a conditional update on the token',
          'Readers follow the pointer, so a late file from an old token is never published',
          'Or route writes through a service that checks the token before writing',
        ],
        modelAnswer:
          'I would stop overwriting a fixed name. Each run writes `2026-12-11.token-N.csv`, which a late writer cannot damage, and the current file is published by a pointer in a database row updated with `WHERE fence <= N`. Readers follow the pointer, so A\'s late file with token 17 exists but is never the published one. If even that is impossible, every write goes through a small service that checks the token first.',
      },    ],
    prerequisites: ['Leases and leader election', 'Idempotency keys', 'Garbage-collection pauses'],
    versions: [],
    references: [
      { title: 'How to do distributed locking (Kleppmann, 2016)', url: 'https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html', kind: 'article' },
      { title: 'The Chubby lock service for loosely-coupled distributed systems (Burrows, OSDI 2006)', url: 'https://www.usenix.org/legacy/events/osdi06/tech/full_papers/burrows/burrows_html/', kind: 'paper', locator: 'Section 2.4, Locks and sequencers' },
    ],
    estimatedSeconds: 600,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Checked by an independent model against the JDK 21 jstack, jcmd and Thread.State docs, the Spring Boot reference and Framework docs, Kleppmann (2016) and the Chubby paper; exhibits matched line by line to the recorded JDK 21.0.5 and Spring Boot 4.2.0 output. Findings applied and re-reviewed. No human expert review.',
      fingerprint: '453e47109beb483a',
    },
  },
])
