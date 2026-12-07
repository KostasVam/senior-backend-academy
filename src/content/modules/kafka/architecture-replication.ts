import { code, defineQuestions } from '@/content/define'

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
  {
    id: 'kafka-replication-004',
    tags: ['replication-factor', 'follower-fetching', 'read-scaling', 'kip-392'],
    difficulty: 'foundational',
    format: 'true-false',
    interaction: 'boolean',
    title: 'Replication factor and consumer read throughput',
    prompt:
      'Topic `page-views` has 12 partitions and replication factor 3. Brokers and consumers run with the default configuration. A colleague proposes raising the replication factor to 5 and argues:\n\n*"Kafka spreads the consumer fetches for a partition across all of its replicas, so more replicas give each partition more read throughput."*\n\nTrue or false: the quoted statement describes how Kafka serves consumers in this configuration.',
    answer: false,
    explanation:
      'False. Every partition has exactly one leader, and with the default configuration **all produce and fetch requests for that partition go to the leader**. Followers fetch from the leader to keep a copy of its log, so that one of them can take over if the leader fails. They exist for durability and availability, not to share read load.\n\nSince Kafka 2.4 (KIP-392) a consumer *can* fetch from a follower, but only when the brokers set `replica.selector.class` (for example to `org.apache.kafka.common.replica.RackAwareReplicaSelector`) and the consumer sets `client.rack`. Even then the selector picks **one** preferred read replica for the consumer, normally the one in its own rack or zone. The purpose is to avoid cross-zone traffic, not to spread a partition across all replicas. The default `replica.selector.class` is unset, which means the leader serves every read.\n\nRaising the replication factor to 5 therefore adds two more full copies of the data, two more follower fetch streams per partition and more disk, while each partition is still read from one broker. Read parallelism in Kafka comes from **partitions**: a consumer group can use at most one active consumer per partition, and independent consumer groups each read the full log.',
    productionImplications:
      'Choose the replication factor for the failures you must survive (3 with `min.insync.replicas=2` is the usual shape), not for read capacity. If a single partition cannot be read fast enough, the bottleneck is almost always consumer-side processing, which more partitions or parallel processing within a partition addresses. Follower fetching is worth enabling when consumers sit in several availability zones and cross-zone transfer is billed, but a follower only serves records up to the high watermark it has learned, so end-to-end latency rises slightly. Every extra replica also raises inter-broker replication traffic, which counts against the same network links that serve consumers.',
    misconceptions: [
      {
        claim: 'Followers serve consumer reads, like read replicas of a database.',
        correction:
          'By default only the leader serves fetches. Follower fetching exists since Kafka 2.4 but must be enabled with a replica selector on the brokers and `client.rack` on the consumer, and it picks one nearby replica rather than balancing across all.',
      },
      {
        claim: 'A higher replication factor makes a topic faster.',
        correction:
          'It makes the topic more durable and more expensive. Write latency with `acks=all` can even grow, because more in-sync replicas must confirm each record.',
      },
    ],
    modelAnswer:
      'That is false. Each partition has one leader, and by default producers and consumers both talk only to the leader; the followers just copy its log so one can take over. Kafka 2.4 added fetching from a follower, but you have to turn it on with a replica selector on the brokers and a rack id on the consumer, and it then picks the nearest replica to save cross-zone traffic, not all replicas. So going from three to five replicas buys durability I probably do not need and costs disk and replication bandwidth. If reads are too slow I would look at partitions and consumer processing.',
    followUps: [
      {
        prompt: 'The consumers run in three availability zones and cross-zone traffic is expensive. What would you configure, and what does it cost?',
        difficulty: 'intermediate',
        keyPoints: [
          'Set broker.rack on every broker to its zone and replica.selector.class to RackAwareReplicaSelector',
          'Set client.rack on each consumer to the zone it runs in',
          'Rack-aware replica placement must have put a replica in each zone for every partition to benefit',
          'Followers serve only up to the high watermark they know, which adds a little end-to-end latency',
        ],
      },
    ],
    prerequisites: ['Partitions, leaders and followers', 'Consumer groups'],
    versions: [
      { tech: 'Apache Kafka', range: '2.4+', note: 'Consumers can fetch from the closest replica when a replica selector is configured (KIP-392).' },
    ],
    references: [
      { title: 'KIP-392: Allow consumers to fetch from closest replica', url: 'https://cwiki.apache.org/confluence/display/KAFKA/KIP-392%3A+Allow+consumers+to+fetch+from+closest+replica', kind: 'spec' },
      { title: 'Apache Kafka 4.0 documentation: Broker configs (replica.selector.class, broker.rack)', url: 'https://kafka.apache.org/40/configuration/broker-configs/', kind: 'official' },
    ],
    estimatedSeconds: 60,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'kafka-replication-005',
    tags: ['replication-traffic', 'capacity-planning', 'network', 'replication-factor'],
    difficulty: 'intermediate',
    format: 'estimation',
    interaction: 'numeric',
    title: 'Outbound broker traffic for one replicated topic',
    prompt:
      'A cluster carries a single topic with **replication factor 3**. Producers write **60 MB/s** into it in total, spread evenly over partitions whose leaders are balanced across the brokers. **Three consumer groups** each read the whole topic, all from the partition leaders (no follower fetching). Nothing else runs on the cluster.\n\nEstimate the total **outbound** network traffic of all brokers combined, in MB/s. Ignore protocol overhead. Batches are stored and sent in the compressed form the producers created, so a byte counts the same wherever it goes.',
    unit: 'MB/s',
    expected: 300,
    fullWithinPct: 5,
    partialWithinFactor: 1.5,
    explanation:
      'Count every stream of bytes that leaves a broker:\n\n1. **Replication.** Each byte a leader appends is fetched by the two followers. Leaders therefore send 2 × 60 = **120 MB/s** to other brokers.\n2. **Consumers.** Each of the three groups reads all 60 MB/s from the leaders: 3 × 60 = **180 MB/s**.\n3. Total outbound: 120 + 180 = **300 MB/s**.\n\nFor comparison, inbound traffic is 60 MB/s from producers plus 120 MB/s arriving at followers, so 180 MB/s. The two common mistakes are counting replication as three copies sent (giving 360 MB/s), when the leader already holds the first copy, and forgetting replication altogether (giving 180 MB/s). Producer bytes are inbound and do not appear in the outbound total.',
    productionImplications:
      'Network, not disk, is often the first limit of a Kafka cluster, and outbound traffic grows with both the replication factor and the number of consumer groups. Every new consumer group that reads a topic in full adds the whole produce rate again. Across three availability zones with one replica per zone, both follower streams cross zones, and on average two thirds of consumer reads do too unless follower fetching is enabled; that cross-zone volume is often the biggest line in a managed-cloud bill. Reassignments and broker recovery add replication traffic on top, which is why replication throttles exist.',
    misconceptions: [
      {
        claim: 'Replication factor 3 means the leader sends three copies of every byte.',
        correction: 'The leader holds one copy and sends one to each follower, so RF 3 means two outbound replication streams.',
      },
      {
        claim: 'Adding consumer groups is free because Kafka does not delete records when they are read.',
        correction: 'Storage does not grow, but every group that reads everything adds the full produce rate to broker outbound traffic.',
      },
    ],
    modelAnswer:
      'Two things leave the brokers: replication and consumer fetches. With replication factor three each leader byte goes to two followers, so 120 megabytes a second. Three groups reading everything is another 180. That is 300 megabytes a second outbound, against 180 inbound. When I size a cluster I always do it this way, because the consumer fan-out and the replication factor multiply the produce rate, and in a multi-zone setup most of that crosses zones.',
    followUps: [
      {
        prompt: 'The three replicas of every partition are in three different availability zones, and the consumers of each group are spread evenly over the zones. How much of the 300 MB/s crosses zones, and how would you reduce it?',
        difficulty: 'advanced',
        keyPoints: [
          'Both follower streams cross zones: 120 MB/s',
          'A consumer reads from a leader in another zone two thirds of the time: about 120 of the 180 MB/s',
          'About 240 MB/s cross-zone in total',
          'Follower fetching with client.rack removes most consumer cross-zone reads; replication traffic remains',
        ],
      },
    ],
    prerequisites: ['Replication factor', 'Consumer groups reading independently'],
    versions: [],
    references: [
      { title: 'Apache Kafka documentation: Design, Replication', url: 'https://kafka.apache.org/documentation/#replication', kind: 'official' },
      { title: 'Kafka: The Definitive Guide, 2nd edition (Shapira, Palino, Sivaram, Petty)', kind: 'book', locator: 'Chapter 2, Installing Kafka: Configuring Kafka Clusters (how many brokers)' },
    ],
    hints: ['Does the leader send its own copy anywhere?', 'Each consumer group reads independently of the others.'],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'kafka-replication-006',
    tags: ['log-end-offset', 'high-watermark', 'isr', 'leader-epoch', 'preferred-leader'],
    difficulty: 'foundational',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Vocabulary of partition replication',
    prompt: 'Match each term from Kafka replication to its definition. Two definitions describe other concepts and match no term.',
    left: [
      { id: 'leo', text: 'Log end offset' },
      { id: 'hw', text: 'High watermark' },
      { id: 'isr', text: 'In-sync replica set' },
      { id: 'epoch', text: 'Leader epoch' },
      { id: 'preferred', text: 'Preferred leader' },
    ],
    right: [
      { id: 'r-leo', text: 'The offset that the next record appended to a particular replica will receive' },
      { id: 'r-hw', text: 'The offset below which every in-sync replica has the data; consumers with the default isolation level read only below it' },
      { id: 'r-isr', text: 'The replicas that have caught up with the leader recently enough to take over without losing committed records' },
      { id: 'r-epoch', text: 'A number that increases each time a new leader is chosen for the partition and is stamped on every record batch' },
      { id: 'r-preferred', text: 'The first replica in the partition assignment, to which leadership is moved back when leaders are rebalanced' },
      { id: 'r-lso', text: 'The offset below which no transaction is still open; consumers using `read_committed` do not read past it' },
      { id: 'r-coordinator', text: 'The broker that manages the membership of a consumer group and stores its committed offsets' },
    ],
    pairs: { leo: 'r-leo', hw: 'r-hw', isr: 'r-isr', epoch: 'r-epoch', preferred: 'r-preferred' },
    explanation:
      'These terms fit together in one picture of a partition:\n\n- Each replica has its own **log end offset** (LEO), the offset its next record will get.\n- The **ISR** is the set of replicas, leader included, that have caught up to the leader log end within `replica.lag.time.max.ms`. Only ISR members are eligible to become leader in a clean election.\n- The **high watermark** is the smallest LEO in the ISR. Records below it are committed, and consumers with `read_uncommitted` (the default) see only those.\n- The **leader epoch** increases with every leader change. Replicas use it to find where their logs diverge after a failover, and consumers send it with fetches to detect truncation.\n- The **preferred leader** is the first replica in the assignment. Brokers are assigned so that preferred leaders are balanced; after restarts the controller (or an operator) moves leadership back to them.\n\nThe two unused definitions are the **last stable offset**, which matters only for transactional reads, and the **group coordinator**, which belongs to consumer groups rather than to replication.',
    productionImplications:
      'Most replication alerts are phrased in these terms: under-replicated partitions (ISR smaller than the replica list), under-min-ISR partitions (writes with `acks=all` rejected), and leader imbalance (leaders not on their preferred replicas). Consumer-visible delay is the gap between the leader LEO and the high watermark, plus, for transactional consumers, the gap to the last stable offset. Knowing which offset a metric or tool reports avoids misreading lag during incidents.',
    misconceptions: [
      {
        claim: 'The high watermark is the last offset the leader has written.',
        correction: 'That is the leader log end offset minus one. The high watermark trails it until every in-sync replica has the records.',
      },
      {
        claim: 'The preferred leader is whichever replica is currently the most up to date.',
        correction: 'It is fixed by position in the replica assignment and is used to keep leadership balanced across brokers, not chosen by freshness.',
      },
    ],
    modelAnswer:
      'Each replica has a log end offset, the next offset it will write. The in-sync replicas are the ones that have recently caught up with the leader, and the high watermark is the minimum log end offset across them, which is as far as normal consumers can read. The leader epoch is bumped on every leader change and is how replicas reconcile diverged logs. The preferred leader is the first replica in the assignment, and leadership is moved back to it to keep load balanced.',
    followUps: [
      {
        prompt: 'A partition has three replicas in its assignment but only two in its ISR. Which alert fires, can producers with `acks=all` still write if `min.insync.replicas=2`, and what happens to the high watermark?',
        difficulty: 'intermediate',
        keyPoints: [
          'The partition is under-replicated',
          'Writes continue: ISR size 2 meets min.insync.replicas=2',
          'The high watermark is the minimum LEO of the two remaining ISR members',
          'One more ISR loss makes acks=all writes fail with NotEnoughReplicas',
        ],
      },
    ],
    prerequisites: ['Partitions, leaders and followers'],
    versions: [
      { tech: 'Apache Kafka', range: '0.11+', note: 'Leader epochs are stored with record batches (KIP-101).' },
    ],
    references: [
      { title: 'Apache Kafka documentation: Design, Replication', url: 'https://kafka.apache.org/documentation/#replication', kind: 'official' },
      { title: 'Kafka: The Definitive Guide, 2nd edition (Shapira, Palino, Sivaram, Petty)', kind: 'book', locator: 'Chapter 6, Kafka Internals: Replication' },
    ],
    estimatedSeconds: 75,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'kafka-replication-007',
    tags: ['preferred-leader-election', 'leader-imbalance', 'rolling-restart', 'operations'],
    difficulty: 'intermediate',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'One broker leads nothing after a rolling restart',
    prompt:
      'A three-broker KRaft cluster hosts 120 partitions, each with replication factor 3, so every broker holds a replica of every partition. Last night the brokers were restarted one at a time, in the order 1, 2, 3, for an operating system patch. This morning broker 1 runs at 80% CPU and network while broker 3 is nearly idle, and produce latency has risen.\n\nGiven the configuration and the partition summary, what is the most appropriate action?',
    exhibits: [
      {
        id: 'broker-config',
        kind: 'code',
        language: 'properties',
        title: 'Broker configuration (excerpt, identical on all brokers)',
        code: code`
          process.roles=broker
          auto.leader.rebalance.enable=false
          unclean.leader.election.enable=false
          default.replication.factor=3
          min.insync.replicas=2
        `,
      },
      {
        id: 'leader-summary',
        kind: 'table',
        title: 'Partition summary per broker',
        columns: ['Broker', 'Replicas hosted', 'Preferred leader for', 'Currently leading', 'Under-replicated partitions'],
        rows: [
          [1, 120, 40, 68, 0],
          [2, 120, 40, 52, 0],
          [3, 120, 40, 0, 0],
        ],
        caption: 'The preferred leader of a partition is the first broker in its replica assignment.',
      },
    ],
    options: [
      {
        id: 'preferred-election',
        text: 'Run a preferred leader election for all partitions, for example `kafka-leader-election.sh --election-type PREFERRED --all-topic-partitions`.',
        rationale:
          'Correct. Every replica is in sync, so leadership can move back to the preferred replicas at once. No data is copied: only the leader role changes, and clients follow it after a metadata refresh. Broker 3 then leads its 40 partitions again.',
      },
      {
        id: 'reassign',
        text: 'Generate a partition reassignment plan with `kafka-reassign-partitions.sh` that moves replicas onto broker 3, and run it with a replication throttle.',
        rationale:
          'Broker 3 already holds a replica of every partition, so there is nothing to move. A reassignment copies data between brokers, which takes hours and adds load, to solve a problem that is only about which replica is leader.',
      },
      {
        id: 'restart-3',
        text: 'Restart broker 3 again, so that it re-registers with the controller and takes back its partitions.',
        rationale:
          'A restart does not give leadership back. While broker 3 is down its remaining leaderships (here none) move away, and when it returns it rejoins as a follower. Leadership only returns through a preferred leader election.',
      },
      {
        id: 'add-partitions',
        text: 'Add 60 partitions to the busiest topics, so that the controller can place the new leaders on broker 3.',
        rationale:
          'New partitions would get balanced leaders, but the existing 120 stay where they are, and adding partitions changes the key-to-partition mapping for keyed topics. It treats the symptom while breaking ordering.',
      },
      {
        id: 'unclean',
        text: 'Temporarily enable unclean leader election, so that the controller is free to pick broker 3 as leader.',
        rationale:
          'Unclean election only matters when no in-sync replica is available. Here all replicas are in sync, so it would change nothing, and leaving it on risks losing acknowledged writes in a later failure.',
      },
    ],
    answer: 'preferred-election',
    explanation:
      'When a broker shuts down, the controller moves the leadership of each partition it led to another in-sync replica. When the broker comes back it rejoins every ISR as a **follower**. Nothing in the restart itself moves leadership back.\n\nWith a rolling restart in the order 1, 2, 3 the last broker restarted ends up leading nothing, because its leaderships went to brokers 1 and 2 and stayed there. The table shows exactly that: broker 3 is the preferred leader for 40 partitions and currently leads none, while brokers 1 and 2 carry all 120 between them. Since leaders handle all produce and consume traffic, broker 1 is overloaded.\n\nKafka can repair this automatically: with `auto.leader.rebalance.enable=true` (the default), the controller checks every `leader.imbalance.check.interval.seconds` (300 by default) and moves leadership back to preferred replicas that are in sync. This cluster has the feature turned off, so an operator has to trigger a **preferred leader election**. It is cheap because it only changes metadata: every replica already has the data, and no bytes are copied.',
    productionImplications:
      'Some teams disable automatic leader rebalancing to avoid leadership moves at unpredictable moments; if you do, preferred leader election must be part of the restart runbook, run after the last broker has rejoined the ISR. Each leadership move makes clients refresh metadata and retry briefly, which is safe with idempotent producers. Alert on the leader count per broker or on the count of partitions not led by their preferred replica, and make sure the replica assignments themselves are balanced, because a preferred leader election can only restore the balance that the assignment defines.',
    misconceptions: [
      {
        claim: 'A broker takes back its partitions as soon as it rejoins the cluster.',
        correction: 'It returns as a follower. Leadership returns only through a preferred leader election, triggered by the controller or by an operator.',
      },
      {
        claim: 'Fixing leader imbalance requires moving data between brokers.',
        correction: 'Leader imbalance with healthy replicas is fixed by changing leadership only. Data movement is needed only when the replica assignment itself is unbalanced.',
      },
    ],
    modelAnswer:
      'All partitions are fully replicated, so this is not a data placement problem, it is a leadership problem. A rolling restart moves leadership away from each broker as it goes down, and the broker comes back as a follower; broker 3 went last, so it leads nothing. Automatic leader rebalancing is switched off here, so nothing has moved leadership back. I would run a preferred leader election for all partitions. It only changes which replica leads, so it is quick and copies no data, and broker 3 goes back to leading its forty partitions. Then I would either re-enable auto rebalancing or put the election into the restart runbook.',
    followUps: [
      {
        prompt: 'After the election broker 3 leads its 40 partitions, but broker 1 is still the busiest. What could explain that, and what would you look at?',
        difficulty: 'advanced',
        keyPoints: [
          'Balanced leader counts do not mean balanced load: some partitions or topics carry far more traffic',
          'Compare bytes in and out per partition leader, not partition counts',
          'Skewed keys can make a few partitions hot',
          'The fix is a reassignment that changes preferred leaders or replica placement based on traffic, or fixing the key skew',
        ],
      },
    ],
    prerequisites: ['Partition leadership', 'In-sync replicas'],
    versions: [
      { tech: 'Apache Kafka', range: '2.4+', note: 'kafka-leader-election.sh replaces the older preferred replica election tool.' },
      { tech: 'Apache Kafka', range: '4.0+', note: 'KRaft only; the active controller performs leader elections, including automatic preferred leader balancing.' },
    ],
    references: [
      { title: 'Apache Kafka 4.0 documentation: Broker configs (auto.leader.rebalance.enable, leader.imbalance.check.interval.seconds)', url: 'https://kafka.apache.org/40/configuration/broker-configs/', kind: 'official' },
      { title: 'Apache Kafka documentation: Operations, Balancing leadership', url: 'https://kafka.apache.org/documentation/#basic_ops_leader_balancing', kind: 'official' },
    ],
    hints: ['Compare "preferred leader for" with "currently leading".', 'Does any replica need data that it does not have?'],
    estimatedSeconds: 110,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'kafka-replication-008',
    tags: ['rack-awareness', 'availability-zones', 'replica-placement', 'min-insync-replicas'],
    difficulty: 'advanced',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Losing an availability zone without rack-aware placement',
    prompt:
      'A KRaft cluster has six brokers, two in each of three availability zones. Topics use replication factor 3 and `min.insync.replicas=2`, and producers use `acks=all`. The brokers were deployed **without** `broker.rack`, so replica placement did not take zones into account. Unclean leader election is disabled.\n\nZone A, holding brokers 1 and 2, fails completely and stays down for hours. Once the controller has fenced brokers 1 and 2, which statements are true? Select all that apply.',
    options: [
      {
        id: 'two-in-zone-unwritable',
        text: 'Partitions with two of their three replicas on brokers 1 and 2 reject `acks=all` produce requests with a not-enough-replicas error.',
        rationale:
          'True. Without zone information, nothing stopped the assignment from putting two replicas in zone A. Those partitions keep one in-sync replica, which is below `min.insync.replicas=2`, so `acks=all` writes are refused.',
      },
      {
        id: 'two-in-zone-readable',
        text: 'Those same partitions still serve consumers, because their surviving replica was in sync and can lead.',
        rationale:
          'True. The surviving replica was in the ISR, so the controller can elect it in a clean election. It serves fetches of the records that were already committed. Only writes with `acks=all` are refused.',
      },
      {
        id: 'one-in-zone-writable',
        text: 'Partitions with one replica in zone A keep accepting `acks=all` writes once their ISR has shrunk to the two survivors.',
        rationale:
          'True. Two in-sync replicas satisfy `min.insync.replicas=2`. Leadership moves if the leader was in zone A, and producers retry onto the new leader.',
      },
      {
        id: 'auto-rereplicate',
        text: 'The controller creates new replicas on brokers in zones B and C to bring every partition back to three copies.',
        rationale:
          'False. Kafka does not re-replicate automatically when a broker is lost. Replicas stay assigned to brokers 1 and 2 until those brokers return or an operator runs a partition reassignment.',
      },
      {
        id: 'set-rack-fixes',
        text: 'Setting `broker.rack` on the surviving brokers and restarting them moves existing replicas so that every partition spans three zones.',
        rationale:
          'False. `broker.rack` is used when replicas are assigned: at topic creation, when partitions are added, or by reassignment tools. Existing assignments are not changed by restarting brokers with a rack set.',
      },
      {
        id: 'acks-one-rejected',
        text: 'Producers that use `acks=1` are also rejected on the partitions that are left with a single in-sync replica.',
        rationale:
          'False. `min.insync.replicas` is enforced only for `acks=all`. An `acks=1` producer is accepted by the surviving leader, with a single copy of each record.',
      },
    ],
    answer: ['two-in-zone-unwritable', 'two-in-zone-readable', 'one-in-zone-writable'],
    explanation:
      'With `broker.rack` set, Kafka spreads each partition\'s replicas over as many racks as possible (KIP-36), so with three zones and replication factor 3 every partition has exactly one replica per zone. Losing a zone then costs every partition one replica, the ISR shrinks to two, and `min.insync.replicas=2` is still met everywhere.\n\nWithout `broker.rack`, Kafka treats all six brokers as interchangeable. Assignment only guarantees that the three replicas are on three *different brokers*, so some partitions end up with both zone-A brokers in their replica list. After the zone fails:\n\n- Partitions with **one** replica in zone A keep two in-sync replicas and stay fully writable.\n- Partitions with **two** replicas in zone A keep one in-sync replica. It can lead, because it was in sync, so reads of committed data continue. Writes with `acks=all` are refused because the ISR is below `min.insync.replicas`, which is the configuration doing its job: refusing writes it cannot protect.\n\nKafka does not heal itself by creating replacement replicas. The replica list of a partition only changes through a reassignment, and `broker.rack` influences placement only when replicas are assigned.',
    productionImplications:
      'Set `broker.rack` before creating topics on any multi-zone cluster. On a cluster that already runs without it, setting the rack is not enough: generate a rack-aware reassignment and execute it with replication throttles. During a zone outage, the decision is between waiting for the zone and reassigning replicas to the surviving brokers, which copies a lot of data at a time when capacity is already reduced. Monitor under-min-ISR partitions, not only under-replicated ones, because they are the partitions that have stopped accepting durable writes.',
    misconceptions: [
      {
        claim: 'Placing replicas on different brokers is enough to survive a zone failure.',
        correction: 'Only if the brokers are known to be in different zones. Without `broker.rack`, two replicas of a partition can share a zone.',
      },
      {
        claim: 'Kafka restores the replication factor automatically after a broker is lost.',
        correction: 'It does not. The replicas stay assigned to the dead broker until it returns or an operator reassigns them.',
      },
      {
        claim: 'A partition below `min.insync.replicas` is completely unavailable.',
        correction: 'It still serves reads and still accepts `acks=0` and `acks=1` writes. Only `acks=all` writes are rejected.',
      },
    ],
    modelAnswer:
      'Without broker.rack, Kafka only guarantees three different brokers, not three different zones, so some partitions have two replicas in the zone that died. Those keep one in-sync replica: it can lead, so consumers keep reading, but acks-all writes are refused because the ISR is below two. Partitions with one replica in that zone carry on normally with two replicas. Kafka will not create new replicas by itself, and setting the rack now and restarting does not move anything either; I would need a rack-aware reassignment. On a multi-zone cluster I set broker.rack before the first topic is created.',
    followUps: [
      {
        prompt: 'During the outage, product owners ask you to make the unwritable partitions writable again. What are your options, and what does each cost?',
        difficulty: 'advanced',
        keyPoints: [
          'Reassign the affected partitions onto surviving brokers in zones B and C; they catch up from the surviving replica, after which writes resume',
          'The reassignment copies the full partition data while capacity is reduced; use throttles and prioritise critical topics',
          'Lowering min.insync.replicas to 1 for a topic restores writes immediately but accepts single-copy durability',
          'Producers switching to acks=1 has the same durability cost and is harder to undo safely',
        ],
      },
      {
        prompt: 'With rack-aware placement the zone loss leaves every partition with two in-sync replicas. What is the next failure that stops `acks=all` writes, and how do Eligible Leader Replicas (KIP-966) in Kafka 4.x change what happens then?',
        difficulty: 'expert',
        keyPoints: [
          'Any further broker failure or slow follower drops some partitions to one ISR member, below min.insync.replicas, so acks=all writes stop there',
          'With ELR enabled, the high watermark does not advance while the ISR is below min.insync.replicas',
          'Replicas removed from the ISR in that state can be kept as eligible leader replicas, so a clean election remains possible if the last ISR member fails',
          'ELR is a preview in 4.0 and enabled by default for new clusters from 4.1; check the cluster feature level',
        ],
      },
    ],
    prerequisites: ['min.insync.replicas and acks', 'Leader election from the ISR'],
    versions: [
      { tech: 'Apache Kafka', range: '0.10+', note: 'Rack-aware replica assignment with broker.rack (KIP-36).' },
      { tech: 'Apache Kafka', range: '4.0+', note: 'KRaft only; the controller fences brokers that stop heartbeating and removes them from ISRs.' },
    ],
    references: [
      { title: 'KIP-36: Rack aware replica assignment', url: 'https://cwiki.apache.org/confluence/display/KAFKA/KIP-36+Rack+aware+replica+assignment', kind: 'spec' },
      { title: 'Apache Kafka 4.0 documentation: Broker configs (broker.rack)', url: 'https://kafka.apache.org/40/configuration/broker-configs/', kind: 'official' },
      { title: 'Apache Kafka documentation: Topic configs, min.insync.replicas', url: 'https://kafka.apache.org/documentation/#topicconfigs_min.insync.replicas', kind: 'official' },
    ],
    hints: ['What does Kafka know about zones when `broker.rack` is not set?', '`min.insync.replicas` applies to one particular `acks` setting.'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07', fingerprint: '415be85f644c8cf2', limitations: 'Options reworded to remove answer cues on 2026-12-07; the reworded options were checked against Kafka 4.0 broker configuration (min.insync.replicas, unclean.leader.election.enable, broker.rack).' },
  },
  {
    id: 'kafka-replication-009',
    tags: ['append-only-log', 'offset', 'consumer-position', 'partition', 'replay'],
    difficulty: 'foundational',
    format: 'single-choice',
    interaction: 'single',
    title: 'Two readers of the same partition and what reading changes',
    prompt:
      'A partition of `orders` holds records at offsets 0 to 9. Consumer group `billing` has read up to offset 6. Consumer group `analytics` has read up to offset 2. Retention has not deleted anything. A producer then appends two more records.\n\nWhich statement describes what is true afterwards?',
    options: [
      {
        id: 'own-position',
        text: 'The new records get offsets 10 and 11. Each group continues from its own position, and `analytics` can still read offsets 3 to 6, unchanged.',
        rationale:
          'Correct. The log is append-only, so new records go at the end with the next offsets, and existing records are not modified. Reading does not remove anything, and each group keeps its own position.',
      },
      {
        id: 'consumed',
        text: 'The records at offsets 0 to 6 were removed when `billing` read them, so `analytics` can only continue from offset 7.',
        rationale:
          'Wrong. Reading does not delete a record. That is the model of a queue with acknowledgements. In a log, records stay until retention removes them, whichever readers have seen them.',
      },
      {
        id: 'shared',
        text: 'The partition keeps one read position that is shared by all readers, so both groups are at offset 6.',
        rationale:
          'Wrong. The position belongs to the reader, not to the log. Each group has its own, which is why two groups can be at different offsets in the same partition.',
      },
      {
        id: 'renumber',
        text: 'Offsets are renumbered when new records arrive, so that the oldest unread record is always at offset 0.',
        rationale:
          'Wrong. An offset is a permanent identifier of a position in the partition. It never changes, which is what lets a reader store it and come back later.',
      },
      {
        id: 'overwrite',
        text: 'A producer that wants to correct the record at offset 4 can overwrite it, and `analytics` will then read the corrected version.',
        rationale:
          'Wrong. Records are immutable and appended only at the end. A correction is a new record at a later offset, and readers decide how to interpret it.',
      },
    ],
    answer: 'own-position',
    explanation:
      'A Kafka partition is an **append-only log**: a totally ordered sequence of records. Three properties define the model.\n\n1. **Immutable records appended at the end.** In the standard model of the log a record is never modified in place, and new records go after the last one. The Kafka documentation says that the log allows serial appends which always go to the last file; that records are immutable is the standard model rather than a sentence of the cited pages.\n2. **Addressed by offset.** Each record has an offset that identifies its position in the partition and does not change.\n3. **The reader owns its position.** The consumer controls where it is in the log. According to the Kafka design documentation, the position of a consumer in each partition is just a single integer, the offset of the next record to read.\n\nBecause reading does not consume anything, several independent readers can read the same data at different speeds, and a reader can deliberately rewind to an old offset and read again. Records are normally removed only by retention or compaction (administrative deletion aside), which is a separate mechanism.',
    productionImplications:
      'Replay and independent consumers follow from this model: a new consumer group can read the whole retained history (if it starts from the earliest offset), and a bug fix can be followed by resetting a group to an earlier offset. The cost is that the broker keeps data for the retention period whether or not it was read, so disk sizing is about retention, not about consumption. Consumer lag, by the usual definition, is the distance between the end of the log and the reader position.',
    misconceptions: [
      {
        claim: 'A record is removed from the topic once it has been consumed.',
        correction:
          'Consumption only moves the reader position. The record normally stays until retention or compaction deletes it (administrative deletion aside), and other readers can still read it.',
      },
      {
        claim: 'The broker tracks one position for the topic.',
        correction: 'Each consumer group keeps its own position per partition, so groups progress independently.',
      },
    ],
    modelAnswer:
      'A partition is an append-only log. Records are immutable, new ones go at the end with the next offset, and the offset is a permanent address for the record. The position is held by the reader and is one integer per partition. So reading does not remove anything. Billing and analytics each continue from their own offset, analytics can still read offsets 3 to 6, and a new consumer group could start from the beginning. Records normally go away only through retention or compaction, administrative deletion aside.',
    followUps: [
      {
        prompt: 'How does this model make replaying after a bug fix possible, and what limits how far back you can go?',
        difficulty: 'intermediate',
        keyPoints: [
          'Reset the group position to an earlier offset and read again, since records are immutable and still in the log',
          'Retention bounds the history: segments older than the retention limit are deleted',
          'Processing must tolerate seeing records twice',
        ],
      },
    ],
    prerequisites: ['Topics and partitions', 'Message ordering'],
    versions: [{ tech: 'Apache Kafka', range: '3.7', note: 'Design documentation, Consumer Position.' }],
    references: [
      {
        title: 'Apache Kafka 3.7 documentation: Design (Consumer Position)',
        url: 'https://kafka.apache.org/37/design/design/',
        kind: 'official',
      },
      {
        title: 'Apache Kafka 3.7 documentation: Implementation (Log)',
        url: 'https://kafka.apache.org/37/implementation/log/',
        kind: 'official',
      },
    ],
    estimatedSeconds: 75,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: '32c0876cfe34e97a',
      limitations:
        'Checked against the Kafka 3.7 design and log implementation pages. Append-only, immutable records are the standard model, and consumer lag is the usual definition. Fixes from the review were applied by the reviewing model and spot-checked by the coordinator.',
    },
  },
])
