import { defineQuestions } from '@/content/define'

export default defineQuestions('kafka', 'architecture-replication', [
  {
    id: 'kafka-replication-001',
    tags: ['high-watermark', 'isr', 'replica-lag', 'acks'],
    difficulty: 'advanced',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'Reading partition state while one follower is slow',
    prompt:
      'Topic `ledger-postings` has replication factor 3 and `min.insync.replicas=2`. Brokers use the default `replica.lag.time.max.ms=30000`. Producers use `acks=all`; consumers use the default isolation level. Broker 3 is alive and still fetching, but its disk is slow.\n\nThe exhibit shows partition 4 at **10:14:20**. Which statement describes what clients observe at that moment?',
    exhibits: [
      {
        id: 'partition-state',
        kind: 'table',
        title: 'ledger-postings-4 at 10:14:20',
        columns: ['Broker', 'Role', 'In ISR', 'Log end offset', 'Last caught up to leader'],
        rows: [
          [1, 'leader', 'yes', 88450, 'n/a'],
          [2, 'follower', 'yes', 88450, '10:14:20'],
          [3, 'follower', 'yes', 88130, '10:14:08'],
        ],
        caption: 'The log end offset is the offset the next appended record will receive.',
      },
    ],
    options: [
      {
        id: 'hw-min-isr-leo',
        text: 'Consumers can fetch up to offset 88,129. Produce requests for later offsets stay unacknowledged until broker 3 catches up or the leader drops it from the ISR.',
        rationale:
          'Correct. The high watermark is the smallest log end offset among the ISR members, here 88,130, and consumers only receive records below it. An `acks=all` request completes when the high watermark passes its records. Broker 3 is still an ISR member because it last caught up 12 seconds ago, less than `replica.lag.time.max.ms`.',
      },
      {
        id: 'quorum-of-two',
        text: 'Consumers can fetch up to offset 88,449 and producers are acknowledged, because two of the three replicas hold those records and `min.insync.replicas=2` is met.',
        rationale:
          '`min.insync.replicas` is not a commit quorum. It is the minimum ISR *size* below which `acks=all` writes are rejected. A record is committed only when **every** current ISR member has it, and broker 3 is still a member.',
      },
      {
        id: 'consumers-read-leo',
        text: 'Consumers can fetch up to offset 88,449 because fetches are served from the end of the leader log. Only the producers are waiting for broker 3.',
        rationale:
          'Consumer fetches are bounded by the high watermark, not by the leader log end offset. Otherwise a consumer could process a record that disappears if the leader fails before the followers have it.',
      },
      {
        id: 'not-enough-replicas',
        text: 'Producers receive `NotEnoughReplicasException` because one replica is behind. Consumers are unaffected and read up to offset 88,449.',
        rationale:
          '`NotEnoughReplicasException` is raised when the ISR has fewer members than `min.insync.replicas`. The ISR still has three members, so writes are accepted; they are only slow to be acknowledged.',
      },
      {
        id: 'removed-by-count',
        text: 'Broker 3 is no longer counted because it is 320 records behind, so the high watermark is 88,450 and nobody is waiting.',
        rationale:
          'ISR membership is decided by time, not by a record count: a follower is removed when it has not caught up to the leader log end for `replica.lag.time.max.ms`. The table also shows broker 3 as an ISR member. (A count-based limit existed before Kafka 0.9 and was removed because bursts caused ISR flapping.)',
      },
    ],
    answer: 'hw-min-isr-leo',
    explanation:
      'Three offsets matter here:\n\n- The **log end offset** (LEO) of each replica: where its next record goes.\n- The **high watermark** (HW): the smallest LEO among the in-sync replicas. Records below it are *committed*: every ISR member has them, so any member can take over as leader without losing them.\n- The position consumers may read up to, which for the default isolation level is the HW.\n\nThe ISR is {1, 2, 3} with LEOs 88,450, 88,450 and 88,130, so the HW is 88,130. Consumers receive offsets up to 88,129. Records 88,130 to 88,449 are in the leader log but not committed. Produce requests with `acks=all` that wrote them are parked on the leader until the HW passes them.\n\nTwo things can release them. Broker 3 catches up, or it fails to reach the leader log end for 30 seconds since 10:14:08 and the leader shrinks the ISR to {1, 2}. The HW then jumps to 88,450 at once, and because two members still satisfy `min.insync.replicas=2`, the waiting producers are acknowledged.',
    productionImplications:
      'A single slow follower shows up as produce latency for `acks=all` clients and as end-to-end delay for consumers, not as an error, for up to `replica.lag.time.max.ms`. If the wait exceeds `request.timeout.ms` the producer retries, which is safe with idempotence but adds load. Watch `IsrShrinksPerSec`, `UnderReplicatedPartitions` and produce request latency together: latency spikes that end exactly when an ISR shrink is logged point at a slow replica. Lowering `replica.lag.time.max.ms` shortens the stall but makes the ISR flap during ordinary GC pauses or disk hiccups, and every shrink reduces the redundancy that acknowledged writes have.',
    misconceptions: [
      {
        claim: '`min.insync.replicas=2` means a write is committed once two replicas have it.',
        correction:
          'A write is committed once all current ISR members have it. `min.insync.replicas` only decides whether the ISR is large enough for `acks=all` writes to be accepted at all.',
      },
      {
        claim: 'Consumers can read a record as soon as the leader has appended it.',
        correction:
          'Consumers read up to the high watermark. A record that has not reached every in-sync replica is not handed out, so consumers cannot see data that a failover could remove.',
      },
      {
        claim: 'A follower leaves the ISR when it is a certain number of messages behind.',
        correction:
          'Since Kafka 0.9 the criterion is time only: not having caught up to the leader log end offset within `replica.lag.time.max.ms`.',
      },
    ],
    modelAnswer:
      'The high watermark is the minimum log end offset across the in-sync replicas, so here it is 88,130, the slow follower. Consumers can only read below that, so they see up to 88,129, and the acks-all produce requests for anything after that are still pending on the leader. Min in-sync replicas of two does not make two copies enough to commit; it only says the ISR must have at least two members for writes to be accepted. The stall ends when broker 3 catches up, or when it has been behind for thirty seconds and the leader removes it from the ISR, at which point the high watermark jumps to 88,450 and the producers get their acknowledgements. So a slow replica costs latency first, and redundancy second.',
    followUps: [
      {
        prompt: 'At 10:14:40 the leader shrinks the ISR to brokers 1 and 2. What changes for producers, for consumers and for durability?',
        difficulty: 'advanced',
        keyPoints: [
          'High watermark advances to 88,450 immediately; pending acks=all requests complete',
          'Consumers can now read the previously withheld records',
          'Acknowledged writes now exist on two brokers instead of three until broker 3 rejoins',
          'One more ISR loss makes the partition reject acks=all writes (ISR below min.insync.replicas)',
        ],
      },
      {
        prompt: 'Broker 2 now also falls behind and is removed, leaving the leader alone in the ISR. What do producers and consumers see, and how do recent Kafka versions treat the high watermark in that state?',
        difficulty: 'expert',
        keyPoints: [
          'acks=all producers get NotEnoughReplicasException (retriable), so writes stop',
          'Consumers keep reading what is already committed',
          'Producers with acks=1 or acks=0 are still accepted, which is why acks must be all for the guarantee',
          'With Eligible Leader Replicas enabled (KIP-966: preview in 4.0, on by default for new clusters from 4.1) the high watermark does not advance while the ISR is smaller than min.insync.replicas',
        ],
      },
    ],
    prerequisites: ['Partitions, leaders and followers', 'Producer acknowledgments'],
    versions: [
      { tech: 'Apache Kafka', range: '0.9+', note: 'ISR membership is time-based only (replica.lag.max.messages was removed).' },
      { tech: 'Apache Kafka', range: '2.5+', note: 'replica.lag.time.max.ms defaults to 30 seconds (10 seconds before).' },
      { tech: 'Apache Kafka', range: '4.0+', note: 'Eligible Leader Replicas (KIP-966) add a strict rule: no high watermark advance below min.insync.replicas. Preview and opt-in in 4.0; enabled by default on new clusters from 4.1.' },
    ],
    references: [
      { title: 'Apache Kafka documentation: Design, Replication', url: 'https://kafka.apache.org/documentation/#replication', kind: 'official' },
      { title: 'Apache Kafka documentation: Broker configs (replica.lag.time.max.ms)', url: 'https://kafka.apache.org/documentation/#brokerconfigs', kind: 'official' },
      { title: 'Kafka: The Definitive Guide, 2nd edition (Shapira, Palino, Sivaram, Petty)', kind: 'book', locator: 'Chapter 6, Kafka Internals: Replication' },
    ],
    hints: ['Which replicas must hold a record before it counts as committed?', 'Compare 12 seconds of lag with the 30-second limit before deciding whether broker 3 still counts.'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-06' },
  },
  {
    id: 'kafka-replication-002',
    tags: ['leader-epoch', 'log-truncation', 'failover', 'kip-101'],
    difficulty: 'expert',
    format: 'order-steps',
    interaction: 'ordering',
    title: 'A failed leader rejoining the partition',
    prompt:
      'Partition `payments-3` has replicas on brokers 1, 2 and 3, all in the ISR. Broker 1 is the leader in **leader epoch 5**. It has appended records up to offset 104. Brokers 2 and 3 have replicated up to offset 102, so their log end offset is 103.\n\nBroker 1 loses power and stays down for ten minutes while producers keep writing. Then it is started again.\n\nPut the events in the order in which they happen.',
    items: [
      { id: 'elect', text: 'The controller picks broker 2 from the ISR as the new leader and records leader epoch 6 for the partition.' },
      { id: 'write', text: 'Broker 2 appends new records from producers starting at offset 103, stamped with epoch 6.' },
      { id: 'restart', text: 'Broker 1 starts, learns from the cluster metadata that broker 2 leads in epoch 6, and becomes a follower.' },
      { id: 'ask', text: 'Broker 1 asks the leader where epoch 5 ends in the leader log and is told: offset 103.' },
      { id: 'truncate', text: 'Broker 1 truncates its log to offset 103, discarding its own records at offsets 103 and 104.' },
      { id: 'fetch', text: 'Broker 1 fetches from offset 103 and receives the records that were written in epoch 6.' },
      { id: 'rejoin', text: 'Broker 1 catches up to the leader high watermark and is added back to the ISR.' },
    ],
    order: ['elect', 'write', 'restart', 'ask', 'truncate', 'fetch', 'rejoin'],
    explanation:
      'Every time the controller appoints a leader for a partition it increments the **leader epoch**. Each record batch carries the epoch of the leader that wrote it, and each replica keeps a small table of *epoch → first offset written in that epoch*.\n\n1. Broker 2 is elected from the ISR with epoch 6. It has every committed record, because the high watermark never exceeded 103.\n2. Broker 2 starts epoch 6 at offset 103. From now on offsets 103 and 104 mean different records on broker 1 and broker 2.\n3. Broker 1 returns as a follower. It must not simply continue fetching from its own log end offset 105: its log has **diverged**.\n4. It therefore asks the leader for the end offset of the last epoch it knows, epoch 5. The leader answers with the first offset of its next epoch: 103.\n5. Broker 1 truncates to 103. Its two extra records were never committed.\n6. It then replicates epoch 6 from offset 103.\n7. Only when its log end offset has reached the leader high watermark (with records from the current epoch) does the leader add it back to the ISR.\n\nThe records lost on broker 1 were above the high watermark. A producer using `acks=all` never received an acknowledgement for them and retries them against the new leader. A producer using `acks=1` *was* acknowledged and has silently lost them.\n\nBefore KIP-101 (Kafka 0.11) a restarted follower truncated to its own high watermark instead. Because a follower learns the leader high watermark one fetch late, that could delete records that were in fact committed, or leave two replicas with different data at the same offset. Originally the question in step 4 was a separate `OffsetsForLeaderEpoch` request; newer brokers get the same answer as a diverging-epoch field in the fetch response.',
    productionImplications:
      'Truncation on a returning leader is normal and appears in the broker log as a truncation message for the partition; it is only data loss for writes that were acknowledged without waiting for the ISR. That is the concrete cost of `acks=1`. It also explains why unclean leader election is dangerous: an out-of-sync replica that becomes leader starts a new epoch at *its* log end, and every other replica then truncates committed records to match it. Consumers are protected the same way: fetch and commit carry the leader epoch, so a consumer whose position was beyond the new leader log gets a truncation error instead of silently reading different records.',
    misconceptions: [
      {
        claim: 'A restarted replica just continues fetching from where its own log ends.',
        correction: 'Its log may contain records the new leader never had. It first reconciles by leader epoch, truncates the divergent suffix, and only then fetches.',
      },
      {
        claim: 'Truncating a returning leader means acknowledged data was lost.',
        correction: 'Only records above the high watermark are removed. With `acks=all` those were never acknowledged. With `acks=1` they were, which is exactly the weaker guarantee that setting buys.',
      },
      {
        claim: 'The high watermark is enough to decide where a follower should truncate.',
        correction: 'Followers learn the high watermark with a delay, so it can be stale after a failover. Leader epochs identify precisely where two logs diverge, which is why KIP-101 replaced high-watermark truncation.',
      },
    ],
    modelAnswer:
      'The controller elects one of the in-sync followers, say broker 2, and bumps the leader epoch from five to six. Broker 2 starts writing at its own log end, offset 103, in the new epoch. When broker 1 comes back it becomes a follower, and before fetching anything it asks the leader where epoch five ends in the leader log. The answer is 103, so broker 1 truncates its two extra records, fetches from 103, and rejoins the ISR once it has caught up. Those truncated records were above the high watermark, so an acks-all producer was never told they were written. The reason Kafka uses epochs rather than the follower high watermark for this is that the high watermark reaches followers a fetch late and can be wrong after a failover.',
    followUps: [
      {
        prompt: 'Why was truncating to the follower high watermark unsafe? Describe a sequence that loses a committed record.',
        difficulty: 'expert',
        keyPoints: [
          'A follower learns the leader high watermark only in the response to its next fetch, so its local value lags',
          'Follower has the record but a stale high watermark; it restarts and truncates the record away',
          'The leader then fails before the follower re-fetches; the follower becomes leader without the committed record',
          'Leader epochs remove the dependency on the lagging high watermark',
        ],
      },
      {
        prompt: 'How does a consumer find out that the offset it was about to read no longer refers to the same record after a failover?',
        difficulty: 'expert',
        keyPoints: [
          'The consumer tracks the leader epoch of the last record it consumed and sends it with fetches and offset commits (KIP-320)',
          'The broker detects a position beyond the end of that epoch and the client raises a log truncation error or applies its reset policy',
          'Without this the consumer would silently continue on a different history',
          'It matters mainly after unclean leader election, since clean elections never truncate below the high watermark',
        ],
      },
    ],
    prerequisites: ['In-sync replicas', 'High watermark', 'Leader election'],
    versions: [
      { tech: 'Apache Kafka', range: '0.11+', note: 'Leader-epoch based truncation (KIP-101).' },
      { tech: 'Apache Kafka', range: '2.7+', note: 'Followers can learn the divergence point from the fetch response instead of a separate request.' },
      { tech: 'Apache Kafka', range: '4.0+', note: 'The controller is the KRaft quorum leader; the sequence is otherwise the same.' },
    ],
    references: [
      {
        title: 'KIP-101: Alter Replication Protocol to use Leader Epoch rather than High Watermark for Truncation',
        url: 'https://cwiki.apache.org/confluence/display/KAFKA/KIP-101+-+Alter+Replication+Protocol+to+use+Leader+Epoch+rather+than+High+Watermark+for+Truncation',
        kind: 'spec',
      },
      { title: 'Apache Kafka documentation: Design, Replication', url: 'https://kafka.apache.org/documentation/#replication', kind: 'official' },
    ],
    hints: ['The new leader must be writing before the old one can compare logs with it.', 'A replica compares histories before it copies anything.'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-06' },
  },
  {
    id: 'kafka-replication-003',
    tags: ['kraft', 'zookeeper', 'controller-quorum', 'metadata-log', 'migration'],
    difficulty: 'advanced',
    format: 'open-ended',
    interaction: 'open',
    title: 'What KRaft changes about the control plane',
    prompt:
      'Your team runs a Kafka 3.6 cluster in ZooKeeper mode and has to move to Kafka 4.x. In the planning meeting a colleague says: *"KRaft is the same controller as before, with ZooKeeper swapped for an internal topic. Nothing changes for us operationally."*\n\nExplain how the control plane really differs between the two designs, which failure behaviour changes as a result, and what constrains the upgrade path.',
    rubric: [
      { id: 'metadata-log', text: 'Explains that cluster metadata is a replicated log maintained by a Raft quorum of controller nodes, and that the active controller is the leader of that quorum', weight: 3, level: 'must' },
      { id: 'majority', text: 'States the majority rule: three controllers tolerate one failure, five tolerate two, and without a majority no metadata change can be made', weight: 2, level: 'must' },
      { id: 'removed-in-4', text: 'States that ZooKeeper mode does not exist in 4.0, so the migration to KRaft must be completed on a 3.x release (3.9 is the last) before upgrading', weight: 2, level: 'must' },
      { id: 'hot-standby', text: 'Explains why controller failover is faster: standby controllers already hold the replicated metadata, instead of a new controller loading all state from ZooKeeper', weight: 2, level: 'senior' },
      { id: 'pull-not-push', text: 'Explains that brokers follow the metadata log by offset instead of receiving pushed state-change requests, which removes divergence between ZooKeeper, controller memory and broker caches', weight: 2, level: 'senior' },
      { id: 'liveness', text: 'Describes broker registration and heartbeats to the controller with fencing, replacing ZooKeeper sessions and ephemeral nodes', weight: 1, level: 'senior' },
      { id: 'data-plane', text: 'Distinguishes control plane from data plane: with the quorum down, existing leaders keep serving reads and writes, but elections, ISR changes and topic changes stop', weight: 2, level: 'senior' },
      { id: 'operations', text: 'Covers operational consequences: dedicated controller nodes versus combined mode, quorum sizing and placement, formatting storage, monitoring quorum health and metadata lag', weight: 2, level: 'staff' },
      { id: 'migration-risk', text: 'Treats the migration as a staged change with a rollback point, and inventories tooling, ACL handling and scripts that talked to ZooKeeper directly', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Says KRaft only changes where metadata is stored and nothing about failover or operations',
      'Believes a 3.x ZooKeeper cluster can be upgraded directly to 4.x',
      'Claims that losing the controller quorum immediately stops all produce and consume traffic',
      'Proposes two controllers, or an even number, for high availability',
      'Confuses the KRaft metadata quorum with replication of ordinary topic partitions',
    ],
    explanation:
      '**The old design.** One broker was elected controller through an ephemeral node in ZooKeeper. The authoritative metadata lived in ZooKeeper, the controller kept a copy in memory, and it pushed changes to brokers with `LeaderAndIsr` and `UpdateMetadata` requests. Three copies of the truth could disagree. When the controller failed, its successor had to read the state of every partition from ZooKeeper before it could act, so failover time grew with the partition count and that bounded cluster size.\n\n**KRaft.** A small set of nodes with `process.roles=controller` forms a Raft quorum. Metadata is an ordered log of records (the `__cluster_metadata` partition) with periodic snapshots. The quorum leader is the active controller; the other controllers replicate the log and are hot standbys. Brokers are observers: they fetch the same log and apply it, and they report the offset they have reached. A change is committed when a majority of controllers has it.\n\n**What changes in failure behaviour.**\n\n- Controller failover is a Raft election among nodes that already have the state, so it takes seconds regardless of partition count.\n- Broker liveness is a heartbeat to the controller. A broker that stops heartbeating is fenced and loses its leaderships, where previously a ZooKeeper session expired.\n- Losing the controller majority freezes the control plane. Partitions with a healthy leader keep serving, but nothing can be elected, no ISR can change, and no topic or configuration can be altered.\n- A broker can no longer be "in ZooKeeper but unknown to the controller" or hold a stale cache without anyone noticing; its metadata offset says how far behind it is.\n\n**Upgrade path.** Kafka 4.0 removed ZooKeeper mode. A ZooKeeper cluster must be upgraded to a 3.x bridge release (3.9 is the last one), migrated to KRaft there, finalised, and only then upgraded to 4.x. The migration provisions a controller quorum, moves metadata while writing to both systems, rolls the brokers into KRaft mode and then finalises; rollback is possible only before finalisation.',
    productionImplications:
      'Plan for three or five dedicated controller nodes spread across failure domains; combined broker and controller nodes are meant for small or non-critical clusters because they cannot be rolled or scaled separately. Controller disks now hold the source of truth: losing a majority of metadata logs is a cluster-level disaster, so do not treat controllers as stateless. Replace ZooKeeper monitoring with quorum monitoring (active controller count, metadata log lag per broker, `kafka-metadata-quorum.sh describe`). Search runbooks and tooling for `--zookeeper` flags, direct znode reads and ZooKeeper-based ACL scripts before the migration, and rehearse the migration and its rollback on a copy of production metadata.',
    misconceptions: [
      {
        claim: 'KRaft replaces ZooKeeper with a topic and leaves the controller unchanged.',
        correction: 'The controller becomes the leader of a Raft quorum with hot standbys, and brokers consume metadata as a log. Failover, liveness detection and the propagation model all change.',
      },
      {
        claim: 'If the controller quorum is lost, the cluster stops serving traffic.',
        correction: 'Existing partition leaders continue to serve. What stops is everything that needs a metadata change: leader election, ISR changes, topic and configuration changes.',
      },
      {
        claim: 'More controllers always means more availability.',
        correction: 'Only a majority matters. Four controllers tolerate one failure, the same as three, and every extra voter adds replication work to each metadata commit.',
      },
    ],
    modelAnswer:
      'It is more than a storage swap. In ZooKeeper mode one broker was the controller, the truth lived in ZooKeeper, and the controller pushed state to brokers; on failover the new controller had to load every partition from ZooKeeper, which is why big clusters had slow failovers. In KRaft a dedicated set of controllers forms a Raft quorum over a metadata log. The quorum leader is the active controller, the others are hot standbys with the same log, and brokers pull that log like followers. So failover is a quick election, brokers cannot quietly drift from the controller, and broker liveness is a heartbeat with fencing instead of a ZooKeeper session.\n\nOperationally I now run three or five controllers, I need a majority of them for any metadata change, and their disks hold the source of truth. If I lose the majority, existing leaders keep serving but nothing can fail over.\n\nFor the upgrade, 4.0 has no ZooKeeper mode at all. We have to go to 3.9, migrate to KRaft there, finalise, and only then go to 4.x. I would rehearse that, and I would look for every script that still talks to ZooKeeper.',
    followUps: [
      {
        prompt: 'Two of your three controllers are lost at the same time. What still works, what does not, and what is the risk if a broker fails during that window?',
        difficulty: 'advanced',
        keyPoints: [
          'No quorum: no metadata changes can be committed',
          'Partitions with a live leader continue to accept produce and fetch requests',
          'A failed broker cannot be fenced and its partitions get no new leader, so they become unavailable',
          'ISR shrinks cannot be recorded, so acks=all writes to partitions with a dead follower stall',
          'Recovery is restoring a majority with intact metadata logs, not starting empty controllers',
        ],
        modelAnswer:
          'With one of three controllers left there is no majority, so the metadata log cannot advance. Brokers keep the metadata they have, so every partition whose leader is alive keeps serving producers and consumers. What I have lost is the ability to change anything: no topic creation, no configuration change, and above all no leader election and no ISR change. If a broker dies now, the partitions it led stay leaderless, and partitions where it was a follower cannot shrink their ISR, so acks-all writes to them hang. The fix is to bring back a majority of controllers with their metadata directories intact. I would not format a fresh controller to get a vote, because a majority of empty logs could elect a leader that is missing committed metadata.',
      },
      {
        prompt: 'Kafka uses a majority quorum for the metadata log but in-sync replica sets for topic data. Why two different replication schemes?',
        difficulty: 'expert',
        keyPoints: [
          'A majority quorum needs 2f+1 replicas to tolerate f failures; an ISR scheme needs f+1',
          'Topic data is large, so f+1 copies save substantial storage and network',
          'ISR commits wait for every in-sync member, so one slow member adds latency until it is removed; a majority commit ignores the slowest',
          'ISR membership and leader choice need an external source of truth, which is the controller; the metadata log cannot depend on something outside itself, so it uses consensus',
        ],
        modelAnswer:
          'It is a cost and dependency trade-off. To survive f failures a majority quorum needs two f plus one copies, while an in-sync replica set needs only f plus one, because any member of the ISR is guaranteed to have every committed record. For terabytes of topic data that difference in copies is real money, so Kafka uses the ISR approach there and accepts its downsides: a commit waits for all in-sync members, and someone has to decide authoritatively who is in the ISR and who leads. That someone is the controller. The metadata log is the thing that provides that authority, so it cannot lean on an outside arbiter; it has to be self-contained consensus, and since metadata is small the extra copies are cheap. A majority quorum also commits at the speed of the faster half, which suits a control plane.',
      },
    ],
    prerequisites: ['Brokers, controllers and partition leadership', 'Raft or majority quorums at a conceptual level'],
    versions: [
      { tech: 'Apache Kafka', range: '3.3+', note: 'KRaft is production-ready for new clusters.' },
      { tech: 'Apache Kafka', range: '3.9', note: 'Last release with ZooKeeper mode; the bridge release for ZooKeeper to KRaft migration.' },
      { tech: 'Apache Kafka', range: '4.0+', note: 'KRaft only. ZooKeeper mode was removed.' },
    ],
    references: [
      { title: 'KIP-500: Replace ZooKeeper with a Self-Managed Metadata Quorum', url: 'https://cwiki.apache.org/confluence/display/KAFKA/KIP-500%3A+Replace+ZooKeeper+with+a+Self-Managed+Metadata+Quorum', kind: 'spec' },
      { title: 'Apache Kafka documentation: Operations, KRaft', url: 'https://kafka.apache.org/documentation/#kraft', kind: 'official' },
      { title: 'KIP-595: A Raft Protocol for the Metadata Quorum', url: 'https://cwiki.apache.org/confluence/display/KAFKA/KIP-595%3A+A+Raft+Protocol+for+the+Metadata+Quorum', kind: 'spec' },
    ],
    estimatedSeconds: 480,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
])
