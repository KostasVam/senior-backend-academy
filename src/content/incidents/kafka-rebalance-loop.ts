import { code, defineIncident } from '@/content/define'

export default defineIncident({
  id: 'incident-kafka-rebalance-loop',
  title: 'Consumer lag grows while the consumers sit almost idle',
  module: 'kafka',
  subtopic: 'consumers',
  difficulty: 'advanced',
  tags: ['consumer-group', 'rebalance', 'max-poll-interval', 'max-poll-records', 'offset-commit', 'consumer-lag'],

  alert:
    '**Lag alert, 10:02 UTC:** consumer group `dispatch-planner` on topic `shipment-requests` has had a total lag above 10,000 records for 10 minutes (currently 19,000 and rising). Warehouse operations report that no dispatch plans have appeared for shipments requested after about 09:40.',

  context: {
    summary:
      '`dispatch-planner` consumes `shipment-requests` (12 partitions, about 14 records per second) with a plain `KafkaConsumer` loop, one consumer per pod, 4 pods. For every record it calls `route-optimizer`, an internal HTTP service owned by another team, and upserts the resulting plan into its own PostgreSQL database keyed by shipment id. Brokers and clients run Apache Kafka 3.7 with the classic consumer group protocol. A second consumer group, `billing-export`, reads the same topic independently.',
    graph: {
      nodes: [
        { id: 'intake', kind: 'service', label: 'shipment-intake', pos: [0, 140] },
        { id: 'kafka', kind: 'kafka', label: 'Kafka: shipment-requests (12 partitions)', pos: [220, 140] },
        { id: 'planner', kind: 'worker', label: 'dispatch-planner (4 pods)', instances: 4, pos: [460, 140] },
        { id: 'optimizer', kind: 'service', label: 'route-optimizer', instances: 3, pos: [700, 60] },
        { id: 'pg', kind: 'sql-db', label: 'PostgreSQL (dispatch plans)', pos: [700, 220] },
        { id: 'billing', kind: 'worker', label: 'billing-export', pos: [460, 290] },
        { id: 'mon', kind: 'monitoring', label: 'Prometheus, lag exporter, tracing', pos: [220, 290] },
      ],
      edges: [
        { id: 'e1', from: 'intake', to: 'kafka', kind: 'async-publish' },
        { id: 'e2', from: 'kafka', to: 'planner', kind: 'consume', label: 'group dispatch-planner' },
        { id: 'e3', from: 'planner', to: 'optimizer', kind: 'sync', label: 'POST /v1/routes/plan' },
        { id: 'e4', from: 'planner', to: 'pg', kind: 'sync', label: 'upsert plan' },
        { id: 'e5', from: 'kafka', to: 'billing', kind: 'consume', label: 'group billing-export' },
        { id: 'e6', from: 'mon', to: 'kafka', kind: 'observes' },
      ],
    },
  },

  timeline: [
    { at: '09:38', text: 'route-optimizer 3.2.0 finishes rolling out. Its own dashboards show no errors.' },
    { at: '09:42', text: 'Last time the committed offsets of group dispatch-planner moved.' },
    { at: '09:47', text: 'First WARN lines from the Kafka client appear in dispatch-planner logs.' },
    { at: '09:52', text: 'Total lag crosses 10,000 records.' },
    { at: '10:02', text: 'Lag alert fires. On-call engineer paged.' },
    { at: '10:04', text: 'A colleague suggests scaling dispatch-planner from 4 to 12 pods, one per partition.' },
  ],

  evidence: [
    {
      category: 'kafka-metrics',
      caption: 'Total lag of group dispatch-planner and the number of offsets it committed in each minute, from the lag exporter.',
      exhibit: {
        id: 'lag-series',
        kind: 'series',
        title: 'Group dispatch-planner on shipment-requests',
        xLabel: 'minutes after 09:30',
        unit: 'records',
        series: [
          { name: 'total lag', points: [[0, 12], [5, 9], [8, 14], [10, 1100], [12, 2300], [15, 4700], [20, 8900], [25, 13100], [30, 17300], [35, 21500], [40, 25700], [45, 29900]] },
          { name: 'offsets committed in the last minute', points: [[0, 840], [5, 845], [8, 838], [10, 270], [12, 262], [13, 0], [15, 0], [20, 0], [25, 0], [30, 0], [35, 0], [40, 0], [45, 0]] },
        ],
        markers: [{ x: 32, label: 'alert' }],
      },
    },
    {
      category: 'resources',
      caption: 'CPU and heap of the dispatch-planner pods, averaged over the 4 pods.',
      exhibit: {
        id: 'pod-resources',
        kind: 'series',
        title: 'dispatch-planner pod resources',
        xLabel: 'minutes after 09:30',
        unit: '% of limit',
        series: [
          { name: 'CPU', points: [[0, 19], [5, 18], [8, 19], [10, 7], [15, 6], [20, 5], [25, 4], [30, 5], [35, 4], [40, 5], [45, 4]] },
          { name: 'Heap used', points: [[0, 41], [5, 43], [8, 40], [10, 44], [15, 42], [20, 45], [25, 41], [30, 43], [35, 44], [40, 42], [45, 43]] },
        ],
        markers: [{ x: 32, label: 'alert' }],
      },
    },
    {
      category: 'logs',
      caption: 'Application log of one dispatch-planner pod, INFO and above, 09:42 to 10:03. Long client messages are shown in full.',
      exhibit: {
        id: 'consumer-log',
        kind: 'code',
        language: 'plaintext',
        title: 'dispatch-planner log, pod dispatch-planner-6d8b7-k2x9p',
        code: code`
          09:42:20.611 INFO  [planner-loop] c.f.dispatch.PlannerLoop : Polled 500 records from [shipment-requests-3], first offset 1841207
          09:47:20.618 WARN  [kafka-coordinator-heartbeat-thread | dispatch-planner] o.a.k.c.c.internals.ConsumerCoordinator : [Consumer clientId=consumer-dispatch-planner-1, groupId=dispatch-planner] consumer poll timeout has expired. This means the time between subsequent calls to poll() was longer than the configured max.poll.interval.ms, which typically implies that the poll loop is spending too much time processing messages. You can address this either by increasing max.poll.interval.ms or by reducing the maximum size of batches returned in poll() with max.poll.records.
          09:47:20.619 INFO  [kafka-coordinator-heartbeat-thread | dispatch-planner] o.a.k.c.c.internals.ConsumerCoordinator : [Consumer clientId=consumer-dispatch-planner-1, groupId=dispatch-planner] Member consumer-dispatch-planner-1-3f0c9a52-6e1d-4b7a-9c2e-51d8a0b7e4f3 sending LeaveGroup request to coordinator kafka-2.internal:9092 (id: 2147483645 rack: null) due to consumer poll timeout has expired.
          09:47:20.620 INFO  [kafka-coordinator-heartbeat-thread | dispatch-planner] o.a.k.c.c.internals.ConsumerCoordinator : [Consumer clientId=consumer-dispatch-planner-1, groupId=dispatch-planner] Resetting generation and member id due to: consumer pro-actively leaving the group
          09:47:20.620 INFO  [kafka-coordinator-heartbeat-thread | dispatch-planner] o.a.k.c.c.internals.ConsumerCoordinator : [Consumer clientId=consumer-dispatch-planner-1, groupId=dispatch-planner] Request joining group due to: consumer pro-actively leaving the group
          09:49:50.704 WARN  [planner-loop] c.f.dispatch.PlannerLoop : Offset commit failed after processing 500 records
            org.apache.kafka.clients.consumer.CommitFailedException: Offset commit cannot be completed since the consumer is not part of an active group for auto partition assignment; it is likely that the consumer was kicked out of the group.
          09:49:50.709 INFO  [planner-loop] o.a.k.c.c.internals.ConsumerCoordinator : [Consumer clientId=consumer-dispatch-planner-1, groupId=dispatch-planner] Giving away all assigned partitions as lost since generation/memberID has been reset, indicating that consumer is in old state or no longer part of the group
          09:49:50.709 INFO  [planner-loop] o.a.k.c.c.i.ConsumerRebalanceListenerInvoker : [Consumer clientId=consumer-dispatch-planner-1, groupId=dispatch-planner] Lost previously assigned partitions shipment-requests-3, shipment-requests-4, shipment-requests-5
          09:49:50.710 INFO  [planner-loop] o.a.k.c.c.internals.ConsumerCoordinator : [Consumer clientId=consumer-dispatch-planner-1, groupId=dispatch-planner] (Re-)joining group
          09:49:50.716 INFO  [planner-loop] o.a.k.c.c.internals.ConsumerCoordinator : [Consumer clientId=consumer-dispatch-planner-1, groupId=dispatch-planner] Request joining group due to: need to re-join with the given member-id: consumer-dispatch-planner-1-b7d14c08-91f3-4e2a-a6c5-0d3b8e7f2a19
          09:49:50.717 INFO  [planner-loop] o.a.k.c.c.internals.ConsumerCoordinator : [Consumer clientId=consumer-dispatch-planner-1, groupId=dispatch-planner] (Re-)joining group
          09:54:38.402 INFO  [planner-loop] o.a.k.c.c.internals.ConsumerCoordinator : [Consumer clientId=consumer-dispatch-planner-1, groupId=dispatch-planner] Successfully joined group with generation Generation{generationId=60, memberId='consumer-dispatch-planner-1-b7d14c08-91f3-4e2a-a6c5-0d3b8e7f2a19', protocolName='range'}
          09:54:38.431 INFO  [planner-loop] o.a.k.c.c.internals.ConsumerCoordinator : [Consumer clientId=consumer-dispatch-planner-1, groupId=dispatch-planner] Successfully synced group in generation Generation{generationId=60, memberId='consumer-dispatch-planner-1-b7d14c08-91f3-4e2a-a6c5-0d3b8e7f2a19', protocolName='range'}
          09:54:38.432 INFO  [planner-loop] o.a.k.c.c.internals.ConsumerCoordinator : [Consumer clientId=consumer-dispatch-planner-1, groupId=dispatch-planner] Notifying assignor about the new Assignment(partitions=[shipment-requests-0, shipment-requests-1, shipment-requests-2, shipment-requests-3])
          09:54:38.433 INFO  [planner-loop] o.a.k.c.c.i.ConsumerRebalanceListenerInvoker : [Consumer clientId=consumer-dispatch-planner-1, groupId=dispatch-planner] Adding newly assigned partitions: shipment-requests-0, shipment-requests-1, shipment-requests-2, shipment-requests-3
          09:54:38.447 INFO  [planner-loop] o.a.k.c.c.internals.ConsumerUtils : [Consumer clientId=consumer-dispatch-planner-1, groupId=dispatch-planner] Setting offset for partition shipment-requests-3 to the committed offset FetchPosition{offset=1841207, offsetEpoch=Optional[12], currentLeader=LeaderAndEpoch{leader=Optional[kafka-1.internal:9092 (id: 1 rack: null)], epoch=12}}
          09:54:38.915 INFO  [planner-loop] c.f.dispatch.PlannerLoop : Polled 500 records from [shipment-requests-3], first offset 1841207
          09:59:38.921 WARN  [kafka-coordinator-heartbeat-thread | dispatch-planner] o.a.k.c.c.internals.ConsumerCoordinator : [Consumer clientId=consumer-dispatch-planner-1, groupId=dispatch-planner] consumer poll timeout has expired. This means the time between subsequent calls to poll() was longer than the configured max.poll.interval.ms, which typically implies that the poll loop is spending too much time processing messages. You can address this either by increasing max.poll.interval.ms or by reducing the maximum size of batches returned in poll() with max.poll.records.
          09:59:38.922 INFO  [kafka-coordinator-heartbeat-thread | dispatch-planner] o.a.k.c.c.internals.ConsumerCoordinator : [Consumer clientId=consumer-dispatch-planner-1, groupId=dispatch-planner] Member consumer-dispatch-planner-1-b7d14c08-91f3-4e2a-a6c5-0d3b8e7f2a19 sending LeaveGroup request to coordinator kafka-2.internal:9092 (id: 2147483645 rack: null) due to consumer poll timeout has expired.
          10:02:09.018 WARN  [planner-loop] c.f.dispatch.PlannerLoop : Offset commit failed after processing 500 records
            org.apache.kafka.clients.consumer.CommitFailedException: Offset commit cannot be completed since the consumer is not part of an active group for auto partition assignment; it is likely that the consumer was kicked out of the group.
        `,
      },
    },
    {
      category: 'logs',
      caption: 'Group coordinator log on broker 2 for group dispatch-planner, 09:47 to 10:05 (excerpt; further lines of the same kinds are omitted). Member ids are shortened to their first eight characters after the client id.',
      exhibit: {
        id: 'coordinator-log',
        kind: 'code',
        language: 'plaintext',
        title: 'kafka-2 server.log, filtered on "dispatch-planner"',
        code: code`
          [2026-11-18 09:47:05,118] INFO [GroupCoordinator 2]: Preparing to rebalance group dispatch-planner in state PreparingRebalance with old generation 57 (__consumer_offsets-31) (reason: Removing member consumer-dispatch-planner-1-c41e7d0a on LeaveGroup; client reason: consumer poll timeout has expired.) (kafka.coordinator.group.GroupCoordinator)
          [2026-11-18 09:47:05,119] INFO [GroupCoordinator 2]: Member MemberMetadata(memberId=consumer-dispatch-planner-1-c41e7d0a, groupInstanceId=None, clientId=consumer-dispatch-planner-1, clientHost=/10.42.3.17, sessionTimeoutMs=45000, rebalanceTimeoutMs=300000, supportedProtocols=List(range, cooperative-sticky)) has left group dispatch-planner through explicit \`LeaveGroup\`; client reason: consumer poll timeout has expired. (kafka.coordinator.group.GroupCoordinator)
          [2026-11-18 09:47:20,624] INFO [GroupCoordinator 2]: Member MemberMetadata(memberId=consumer-dispatch-planner-1-3f0c9a52, ..., clientHost=/10.42.1.44, ...) has left group dispatch-planner through explicit \`LeaveGroup\`; client reason: consumer poll timeout has expired. (kafka.coordinator.group.GroupCoordinator)
          [2026-11-18 09:47:31,207] INFO [GroupCoordinator 2]: Member MemberMetadata(memberId=consumer-dispatch-planner-1-a81e25f6, ..., clientHost=/10.42.2.9, ...) has left group dispatch-planner through explicit \`LeaveGroup\`; client reason: consumer poll timeout has expired. (kafka.coordinator.group.GroupCoordinator)
          [2026-11-18 09:47:48,902] INFO [GroupCoordinator 2]: Member MemberMetadata(memberId=consumer-dispatch-planner-1-e95b03d7, ..., clientHost=/10.42.4.61, ...) has left group dispatch-planner through explicit \`LeaveGroup\`; client reason: consumer poll timeout has expired. (kafka.coordinator.group.GroupCoordinator)
          [2026-11-18 09:47:48,903] INFO [GroupCoordinator 2]: Group dispatch-planner with generation 58 is now empty (__consumer_offsets-31) (kafka.coordinator.group.GroupCoordinator)
          [2026-11-18 09:49:35,214] INFO [GroupCoordinator 2]: Dynamic member with unknown member id joins group dispatch-planner in Empty state. Created a new member id consumer-dispatch-planner-1-07aa6b31 and request the member to rejoin with this id. (kafka.coordinator.group.GroupCoordinator)
          [2026-11-18 09:49:35,221] INFO [GroupCoordinator 2]: Preparing to rebalance group dispatch-planner in state PreparingRebalance with old generation 58 (__consumer_offsets-31) (reason: Adding new member consumer-dispatch-planner-1-07aa6b31 with group instance id None; client reason: need to re-join with the given member-id: consumer-dispatch-planner-1-07aa6b31) (kafka.coordinator.group.GroupCoordinator)
          [2026-11-18 09:49:38,223] INFO [GroupCoordinator 2]: Stabilized group dispatch-planner generation 59 (__consumer_offsets-31) with 1 members (kafka.coordinator.group.GroupCoordinator)
          [2026-11-18 09:49:38,241] INFO [GroupCoordinator 2]: Assignment received from leader consumer-dispatch-planner-1-07aa6b31 for group dispatch-planner for generation 59. The group has 1 members, 0 of which are static. (kafka.coordinator.group.GroupCoordinator)
          [2026-11-18 09:49:50,712] INFO [GroupCoordinator 2]: Dynamic member with unknown member id joins group dispatch-planner in Stable state. Created a new member id consumer-dispatch-planner-1-b7d14c08 and request the member to rejoin with this id. (kafka.coordinator.group.GroupCoordinator)
          [2026-11-18 09:49:50,719] INFO [GroupCoordinator 2]: Preparing to rebalance group dispatch-planner in state PreparingRebalance with old generation 59 (__consumer_offsets-31) (reason: Adding new member consumer-dispatch-planner-1-b7d14c08 with group instance id None; client reason: need to re-join with the given member-id: consumer-dispatch-planner-1-b7d14c08) (kafka.coordinator.group.GroupCoordinator)
          [2026-11-18 09:54:38,371] INFO [GroupCoordinator 2]: Member MemberMetadata(memberId=consumer-dispatch-planner-1-07aa6b31, ..., clientHost=/10.42.3.17, ...) has left group dispatch-planner through explicit \`LeaveGroup\`; client reason: consumer poll timeout has expired. (kafka.coordinator.group.GroupCoordinator)
          [2026-11-18 09:54:38,398] INFO [GroupCoordinator 2]: Stabilized group dispatch-planner generation 60 (__consumer_offsets-31) with 3 members (kafka.coordinator.group.GroupCoordinator)
          [2026-11-18 09:57:08,560] INFO [GroupCoordinator 2]: Preparing to rebalance group dispatch-planner in state PreparingRebalance with old generation 60 (__consumer_offsets-31) (reason: Adding new member consumer-dispatch-planner-1-d2c8f914 with group instance id None; client reason: need to re-join with the given member-id: consumer-dispatch-planner-1-d2c8f914) (kafka.coordinator.group.GroupCoordinator)
          [2026-11-18 09:59:39,480] INFO [GroupCoordinator 2]: Stabilized group dispatch-planner generation 61 (__consumer_offsets-31) with 1 members (kafka.coordinator.group.GroupCoordinator)
          [2026-11-18 10:02:09,031] INFO [GroupCoordinator 2]: Preparing to rebalance group dispatch-planner in state PreparingRebalance with old generation 61 (__consumer_offsets-31) (reason: Adding new member consumer-dispatch-planner-1-5e70a1bc with group instance id None; client reason: need to re-join with the given member-id: consumer-dispatch-planner-1-5e70a1bc) (kafka.coordinator.group.GroupCoordinator)
          [2026-11-18 10:04:39,502] INFO [GroupCoordinator 2]: Stabilized group dispatch-planner generation 62 (__consumer_offsets-31) with 3 members (kafka.coordinator.group.GroupCoordinator)
        `,
      },
    },
    {
      category: 'kafka-metrics',
      caption: 'Committed offsets and log end offsets of three partitions at two points in time, from `kafka-consumer-groups.sh --describe --group dispatch-planner`.',
      exhibit: {
        id: 'group-offsets',
        kind: 'table',
        title: 'Group dispatch-planner: offsets at 09:45 and at 10:05',
        columns: ['Partition', 'Committed 09:45', 'Committed 10:05', 'Log end 09:45', 'Log end 10:05', 'Lag 09:45', 'Lag 10:05'],
        rows: [
          ['shipment-requests-3', 1841207, 1841207, 1841612, 1843012, 405, 1805],
          ['shipment-requests-4', 1839955, 1839955, 1840331, 1841731, 376, 1776],
          ['shipment-requests-5', 1840310, 1840310, 1840718, 1842118, 408, 1808],
          ['All 12 partitions', '', '', '', '', 4720, 21520],
        ],
        caption: 'At 10:05 the tool also printed: "Warning: Consumer group \'dispatch-planner\' is rebalancing."',
      },
    },
    {
      category: 'config',
      caption: 'Consumer configuration as logged by the Kafka client at startup (selected lines), and the HTTP client settings from application.yml.',
      exhibit: {
        id: 'consumer-config',
        kind: 'code',
        language: 'plaintext',
        title: 'dispatch-planner 2.8.1: consumer and HTTP client configuration',
        code: code`
          INFO  [main] o.a.k.clients.consumer.ConsumerConfig : ConsumerConfig values:
              auto.offset.reset = earliest
              client.id = consumer-dispatch-planner-1
              enable.auto.commit = false
              fetch.max.wait.ms = 500
              group.id = dispatch-planner
              group.instance.id = null
              heartbeat.interval.ms = 3000
              max.poll.interval.ms = 300000
              max.poll.records = 500
              partition.assignment.strategy = [class org.apache.kafka.clients.consumer.RangeAssignor, class org.apache.kafka.clients.consumer.CooperativeStickyAssignor]
              session.timeout.ms = 45000

          # application.yml
          route-optimizer:
            base-url: http://route-optimizer.logistics.svc:8080
            connect-timeout: 2s
            read-timeout: 30s
        `,
      },
    },
    {
      category: 'code',
      caption: 'The consumer loop of dispatch-planner. Apart from the log statement added on Monday, it has not changed for five months.',
      exhibit: {
        id: 'consumer-code',
        kind: 'code',
        language: 'java',
        title: 'PlannerLoop.java',
        code: code`
          public void run() {
              consumer.subscribe(List.of("shipment-requests"));
              while (running.get()) {
                  ConsumerRecords<String, ShipmentRequest> records = consumer.poll(Duration.ofSeconds(1));
                  if (records.isEmpty()) {
                      continue;
                  }
                  logPolled(records);   // "Polled N records from [partitions], first offset X"

                  for (ConsumerRecord<String, ShipmentRequest> record : records) {
                      RoutePlan plan = routeOptimizer.plan(record.value());   // blocking HTTP call
                      plans.upsert(record.value().shipmentId(), plan);        // keyed by shipment id
                  }

                  try {
                      consumer.commitSync();
                  } catch (CommitFailedException e) {
                      log.warn("Offset commit failed after processing {} records", records.count(), e);
                  }
              }
          }
        `,
      },
    },
    {
      category: 'traces',
      caption: 'Latency of `POST /v1/routes/plan` on route-optimizer as measured by its callers. Error rate is 0% throughout.',
      exhibit: {
        id: 'optimizer-latency',
        kind: 'series',
        title: 'route-optimizer: POST /v1/routes/plan latency',
        xLabel: 'minutes after 09:30',
        unit: 'ms',
        series: [
          { name: 'p50', points: [[0, 148], [5, 151], [7, 149], [8, 610], [9, 880], [10, 902], [15, 897], [20, 905], [25, 893], [30, 899], [35, 908], [40, 896], [45, 901]] },
          { name: 'p99', points: [[0, 236], [5, 244], [7, 239], [8, 1190], [9, 1280], [10, 1310], [15, 1295], [20, 1330], [25, 1302], [30, 1318], [35, 1326], [40, 1299], [45, 1311]] },
        ],
        markers: [{ x: 8, label: 'route-optimizer 3.2.0 rollout complete' }],
      },
    },
    {
      category: 'traces',
      caption: 'Trace of the processing of one record by dispatch-planner at 09:56.',
      exhibit: {
        id: 'trace-record',
        kind: 'trace',
        title: 'Trace a90c…e17, shipment-requests process (partition 6, offset 1840122), 921 ms',
        spans: [
          { id: 'root', service: 'dispatch-planner', op: 'shipment-requests process', startMs: 0, durMs: 921 },
          { id: 'http', parent: 'root', service: 'dispatch-planner', op: 'HTTP POST /v1/routes/plan', startMs: 2, durMs: 909 },
          { id: 'srv', parent: 'http', service: 'route-optimizer', op: 'POST /v1/routes/plan', startMs: 4, durMs: 905 },
          { id: 'load', parent: 'srv', service: 'route-optimizer', op: 'load depot and vehicle data', startMs: 6, durMs: 21 },
          { id: 'solve', parent: 'srv', service: 'route-optimizer', op: 'RouteSolver.solve (time-window constraints)', startMs: 28, durMs: 874 },
          { id: 'db', parent: 'root', service: 'postgresql', op: 'INSERT dispatch_plan ... ON CONFLICT (shipment_id) DO UPDATE', startMs: 913, durMs: 6 },
        ],
      },
    },
    {
      category: 'deploys',
      caption: 'Deployments in the last 72 hours across the services in this flow.',
      exhibit: {
        id: 'deploy-history',
        kind: 'deploys',
        title: 'Deployment history',
        entries: [
          { at: 'Mon 14:20', service: 'dispatch-planner', version: '2.8.1', summary: 'Logging: include partition and first offset when a batch is polled' },
          { at: 'Tue 11:05', service: 'shipment-intake', version: '5.3.0', summary: 'New optional field "delivery window" on shipment requests' },
          { at: 'Today 09:31 to 09:38', service: 'route-optimizer', version: '3.2.0', summary: 'Respect delivery time windows when planning routes (more accurate, more solver iterations)' },
        ],
      },
    },
    {
      category: 'kafka-metrics',
      caption: 'Broker and topic health at two points in time.',
      exhibit: {
        id: 'broker-health',
        kind: 'table',
        title: 'Kafka cluster (3 brokers) and topic shipment-requests',
        columns: ['Metric', '09:30', '10:05'],
        rows: [
          ['UnderReplicatedPartitions (cluster)', 0, 0],
          ['OfflinePartitionsCount', 0, 0],
          ['ActiveControllerCount', 1, 1],
          ['Leader elections in the last hour', 0, 0],
          ['Produce request total time p99 (ms)', 5, 5],
          ['Fetch (consumer) request total time p99 (ms)', 502, 503],
          ['shipment-requests: messages in per second', 14.1, 13.9],
          ['Group billing-export on shipment-requests: total lag', 3, 5],
        ],
      },
    },
  ],

  initialEvidence: ['lag-series', 'pod-resources'],
  budgetMinutes: 30,

  steps: [
    {
      id: 'consumer-logs',
      label: 'Read the dispatch-planner application log on one pod',
      costMinutes: 4,
      reveals: ['consumer-log'],
      value: 'key',
      rationale: 'The Kafka client says what is happening in plain words: the poll timeout expired, the member left the group, the commit failed, and after rejoining the consumer was positioned at the same committed offset as before. The timestamps give you the numbers: 300 s from poll to eviction, 450 s from poll to the failed commit.',
    },
    {
      id: 'group-state',
      label: 'Inspect the consumer group: coordinator log on the broker and committed offsets over time',
      costMinutes: 4,
      reveals: ['coordinator-log', 'group-offsets'],
      value: 'key',
      rationale: 'Shows that this is the whole group and not one unlucky pod: every member leaves with the same client reason, generations climb from 57 to 62 in 18 minutes, and the committed offsets have not moved at all since 09:42. It also shows that every departure is an explicit LeaveGroup, not a heartbeat expiry.',
    },
    {
      id: 'config-code',
      label: 'Read the consumer configuration and the poll loop',
      costMinutes: 5,
      reveals: ['consumer-config', 'consumer-code'],
      value: 'key',
      rationale: 'Gives the two numbers the client warning refers to (500 records per poll, 300 s between polls) and the structure that connects them: every record of a batch is processed synchronously before the next `poll()`, and the single commit comes only at the end.',
    },
    {
      id: 'downstream',
      label: 'Check the latency of route-optimizer and trace the processing of one record',
      costMinutes: 4,
      reveals: ['optimizer-latency', 'trace-record'],
      value: 'supporting',
      rationale: 'Supplies the missing factor: about 0.9 s per record instead of 0.15 s. With it the arithmetic closes: 500 × 0.9 s = 450 s, which is longer than 300 s. It also shows records are processed successfully, so nothing is crashing.',
    },
    {
      id: 'deploys',
      label: 'Review recent deployments in this flow',
      costMinutes: 2,
      reveals: ['deploy-history'],
      value: 'supporting',
      rationale: 'Cheap, and it points at the only change of the morning, in a service the consumer depends on. The consumer itself was not deployed, which tells you to look for a limit that was always there.',
    },
    {
      id: 'broker-health',
      label: 'Check Kafka broker health: replication, controller, request latencies',
      costMinutes: 5,
      reveals: ['broker-health'],
      value: 'low',
      rationale: 'Rebalances make people suspect the cluster. The brokers are healthy and another group reads the same topic without lag, so the cluster is ruled out, but the client log had already said the cause is on the consumer side.',
    },
    {
      id: 'restart',
      label: 'Restart all dispatch-planner pods and watch the lag',
      costMinutes: 6,
      reveals: [],
      value: 'misleading',
      rationale: 'After the restart the group forms quickly and looks healthy for five minutes, which is easy to mistake for recovery. Each pod has fetched 500 records from the unchanged committed offsets and will be evicted at the 300-second mark like before.',
    },
    {
      id: 'scale-out',
      label: 'Scale dispatch-planner to 12 pods, one per partition, and watch the lag',
      costMinutes: 7,
      reveals: [],
      value: 'misleading',
      rationale: 'Lag invites "add consumers". The time a consumer needs for one batch does not depend on how many consumers there are: each of the 12 would still take 450 s for 500 records. Every joining pod also triggers another rebalance in a group that cannot complete one.',
    },
    {
      id: 'session-timeout',
      label: 'Raise session.timeout.ms to 120 s, redeploy and watch the group',
      costMinutes: 8,
      reveals: [],
      value: 'misleading',
      rationale: 'The session timeout governs missed heartbeats, and heartbeats come from a background thread that is working fine. The members leave because of `max.poll.interval.ms`, a different timer, so this redeploy changes nothing and uses a quarter of the budget.',
    },
  ],

  hypotheses: [
    {
      id: 'poll-interval-exceeded',
      statement:
        'Processing one polled batch (500 records at about 0.9 s each) takes longer than max.poll.interval.ms (300 s), so every consumer leaves the group before it can commit, and the same records are fetched again after each rebalance.',
      verdict: 'root',
      why: 'The client logs "consumer poll timeout has expired" exactly 300 s after each poll and fails the commit 450 s after it. The broker records explicit LeaveGroup requests with that client reason from every member. After rejoining, partition 3 is positioned at offset 1841207 again, and committed offsets have been frozen since 09:42. 500 × 0.9 s = 450 s > 300 s.',
    },
    {
      id: 'optimizer-slower',
      statement: 'route-optimizer 3.2.0 made each planning call about six times slower.',
      verdict: 'contributing',
      why: 'This is the trigger. At 150 ms per record a full batch took 75 s and the group had capacity to spare (about 27 records per second against 14 arriving). At 900 ms capacity fell to about 4.4 records per second, a backlog formed, polls began returning full batches of 500, and a full batch no longer fits in the poll interval. A slower dependency should cause slower progress; the consumer\'s batch and interval settings turned it into no progress at all.',
    },
    {
      id: 'session-timeout',
      statement: 'Consumers are being removed because heartbeats to the coordinator are lost or delayed (session timeout).',
      verdict: 'wrong',
      why: 'The heartbeat thread is alive: it is the thread that logs the warning and sends the LeaveGroup. The broker log says "through explicit LeaveGroup; client reason: consumer poll timeout has expired", not "removing member … on heartbeat expiration". Departures come 300 s after a poll, not 45 s after a missed heartbeat.',
    },
    {
      id: 'too-few-consumers',
      statement: 'Four consumers are simply too few for the load; with more instances the group would catch up.',
      verdict: 'wrong',
      why: 'Too little capacity produces slow progress. Here commits are exactly zero since 09:42 while CPU is at 5%. The duration of a batch is records × time per record on one consumer and is the same with 4 or 12 members. (Capacity is also short at 0.9 s per record, but that is a second problem that only matters once commits succeed again.)',
    },
    {
      id: 'broker-unstable',
      statement: 'The Kafka cluster is unstable (coordinator or leader changes), which forces the group to rebalance.',
      verdict: 'wrong',
      why: 'No leader elections, no under-replicated partitions, normal request latencies, and the `billing-export` group reads the same topic with a lag of 5. Every rebalance in the coordinator log is started by a member leaving or rejoining.',
    },
    {
      id: 'poison-record',
      statement: 'A malformed record makes the consumer fail and restart at the same offset.',
      verdict: 'wrong',
      why: 'There are no processing exceptions. The log says "Offset commit failed after processing 500 records": the whole batch was processed, and the trace shows a record completing normally in 921 ms. The failure is the commit, not a record.',
    },
  ],

  mitigations: [
    {
      id: 'rollback-optimizer',
      text: 'Ask the owning team to roll route-optimizer back to 3.1.x',
      effect: 'resolves',
      why: 'At 150 ms per record a batch of 500 takes 75 s, well inside the poll interval, so commits succeed again as soon as the group next stabilises. With about 27 records per second of capacity against 14 arriving, a backlog of 35,000 drains in roughly 45 minutes. Time-window planning is unavailable meanwhile.',
    },
    {
      id: 'lower-max-poll-records',
      text: 'Set max.poll.records to 100 on dispatch-planner and redeploy',
      effect: 'reduces',
      why: '100 × 0.9 s = 90 s per batch, so consumers stay in the group and offsets advance again. It does not restore throughput: four sequential consumers manage about 4.4 records per second against 14 arriving, so lag keeps growing, only more slowly, until the optimizer is faster or processing is parallelised.',
    },
    {
      id: 'scale-out',
      text: 'Scale dispatch-planner from 4 to 12 pods',
      effect: 'neutral',
      why: 'Each pod still needs 450 s for a batch of 500 and is evicted after 300 s. The extra members add rebalances to a group that is already cycling.',
    },
    {
      id: 'raise-session-timeout',
      text: 'Raise session.timeout.ms from 45 s to 120 s',
      effect: 'neutral',
      why: 'No session is timing out. Since KIP-62 liveness of the process (heartbeats, session.timeout.ms) and liveness of processing (max.poll.interval.ms) are separate timers, and only the second one is expiring.',
    },
    {
      id: 'restart',
      text: 'Restart the dispatch-planner pods',
      effect: 'neutral',
      why: 'The pods come back, fetch 500 records from the same committed offsets, and repeat the cycle. It only resets the five-minute clock.',
    },
    {
      id: 'reset-offsets',
      text: 'Stop the consumers and reset the group offsets to latest to clear the backlog',
      effect: 'harmful',
      why: 'The lag graph goes to zero and about 30,000 shipment requests are never planned. The backlog is real work that warehouses are waiting for, and the loop would start again with the next full batch anyway.',
    },
  ],

  fixes: [
    {
      id: 'bound-batch',
      text: 'Bound the work done between two polls: a client timeout of a few seconds on the optimizer call, and max.poll.records sized so that records × worst-case time per record stays well below max.poll.interval.ms',
      quality: 'root',
      why: 'The defect is that nothing related the batch size to the poll interval; it worked only while the dependency was fast. With a 2 s timeout and 50 records per poll, the worst case is 100 s against a 300 s limit, so a slow dependency degrades throughput but can no longer stop progress.',
    },
    {
      id: 'parallel-processing',
      text: 'Process partitions concurrently on a bounded worker pool, using pause() and resume() to keep calling poll(), and commit each partition only after its records are done',
      quality: 'defense',
      why: 'Restores throughput headroom and keeps the consumer polling regardless of processing time, while preserving per-partition order and at-least-once commits. It is more code to get right (rebalance callbacks must wait for or discard in-flight work), which is why bounding the batch comes first.',
    },
    {
      id: 'alerts',
      text: 'Alert on consumer rebalance rate, failed commits and time between polls, not only on lag',
      quality: 'defense',
      why: 'The client exposes `rebalance-rate-per-hour`, `failed-rebalance-total`, `time-between-poll-max` and `last-poll-seconds-ago`. An alert on `last-poll-seconds-ago` above, say, 120 s would have fired at 09:44, before the first eviction, and would name the cause; lag only tells you something is wrong 20 minutes later.',
    },
    {
      id: 'raise-poll-interval',
      text: 'Raise max.poll.interval.ms to 30 minutes and leave everything else as it is',
      quality: 'cosmetic',
      why: 'It makes today\'s batch fit and moves the cliff to 3.6 s per record. The price is that a consumer that is really stuck keeps its partitions for 30 minutes, and every rebalance may wait that long for slow members, because the same value is the rebalance timeout.',
    },
    {
      id: 'cooperative',
      text: 'Switch the assignor to CooperativeStickyAssignor so that rebalances are incremental',
      quality: 'cosmetic',
      why: 'Incremental rebalancing reduces how much a rebalance disrupts healthy members. A consumer that exceeds the poll interval is still removed from the group and its uncommitted batch is still redelivered, so the loop remains.',
    },
    {
      id: 'ack-first',
      text: 'Commit offsets immediately after poll() and hand the records to an unbounded thread pool',
      quality: 'harmful',
      why: 'The group becomes stable and the lag disappears because offsets no longer mean "processed". A crash or deployment loses every record still in the pool, and with a slow optimizer the in-memory queue grows without limit until the pod is killed.',
    },
  ],

  notesRubric: [
    { id: 'mechanism', text: 'Explains the loop: batch time exceeds max.poll.interval.ms, the member leaves, the commit fails, the same offsets are fetched again', weight: 3, level: 'must' },
    { id: 'arithmetic', text: 'Shows the arithmetic with numbers from the evidence (500 records × about 0.9 s = 450 s against 300 s)', weight: 2, level: 'must' },
    { id: 'two-timers', text: 'Distinguishes max.poll.interval.ms from session.timeout.ms and cites the explicit LeaveGroup reason', weight: 2, level: 'senior' },
    { id: 'trigger-vs-cause', text: 'Separates the trigger (slower route-optimizer) from the cause (unbounded work per poll)', weight: 2, level: 'senior' },
    { id: 'why-not-scale', text: 'Explains why more consumers or a restart cannot help, and why CPU is low', weight: 1, level: 'senior' },
    { id: 'cliff', text: 'Describes the two phases: capacity shortfall builds a backlog, full batches then push the consumer over the limit', weight: 1, level: 'staff' },
    { id: 'side-effects', text: 'Considers the repeated side effects of redelivery (here an idempotent upsert) and what would happen if they were not idempotent', weight: 1, level: 'staff' },
  ],

  debrief: {
    narrative:
      'The consumer loop processes every record of a polled batch synchronously, one HTTP call to `route-optimizer` each, and commits once at the end. With the defaults, a poll may return up to 500 records and the consumer must call `poll()` again within 300 seconds. Nobody had connected those two numbers, and for months they did not need to: at 150 ms per call, even a full batch took 75 seconds.\n\nAt 09:38 `route-optimizer` 3.2.0 made each call take about 900 ms. The first effect was a capacity shortfall: four sequential consumers could now handle about 4.4 records per second against 14 arriving. A backlog formed, and with a backlog each poll returns more records than the last. Within four minutes polls were returning the full 500, and a batch of 500 now takes 450 seconds.\n\nFrom then on the group cannot make progress. At 300 seconds the client\'s heartbeat thread notices that `poll()` has not been called, logs the poll-timeout warning and sends a LeaveGroup. The processing thread, unaware, finishes the batch at 450 seconds and calls `commitSync()`, which fails with `CommitFailedException` because the consumer is no longer a member. It rejoins, is assigned partitions, reads the unchanged committed offset, fetches the same 500 records and starts again. Members that finish early wait in the join for the ones still working, which is why the pods are idle most of the time and generations alternate between one and three members. Lag grows at the full production rate while CPU sits at 5%.\n\nThe work itself was not lost or corrupted only because the plan upsert is idempotent; each record in those batches was planned several times.',
    idealPath: ['deploys', 'consumer-logs', 'group-state', 'config-code', 'downstream'],
    prevention:
      '- Treat `max.poll.records × worst-case time per record < max.poll.interval.ms` as an invariant, write it next to the configuration, and enforce the worst case with a client timeout.\n- Keep long or variable work out of the poll thread, or use `pause()` and `resume()` so that polling continues while work is in flight.\n- Alert on rebalance rate, failed commits and time between polls. Lag alone cannot distinguish "slow" from "stuck".\n- Agree latency budgets with the teams you call synchronously, and test the consumer with the dependency slowed down.\n- Make side effects idempotent: any consumer that can be evicted will redeliver.',
    interviewAngle:
      'A classic question is "lag is growing and the consumers are idle; what do you check?". Strong answers name the two liveness timers and what each protects against, read the client message literally, and do the multiplication instead of guessing. They explain why adding consumers, restarting and raising the session timeout do nothing, mitigate by making a batch fit in the interval again, and then discuss the design choices: bounded batches with timeouts, decoupling polling from processing with pause and resume, the cost of a very large poll interval (it is also the rebalance timeout), and the idempotency that redelivery requires.',
  },

  references: [
    { title: 'Apache Kafka documentation: consumer configuration (max.poll.interval.ms, max.poll.records, session.timeout.ms)', url: 'https://kafka.apache.org/documentation/#consumerconfigs', kind: 'official' },
    { title: 'KafkaConsumer Javadoc: "Detecting Consumer Failures"', url: 'https://kafka.apache.org/37/javadoc/org/apache/kafka/clients/consumer/KafkaConsumer.html', kind: 'official' },
    { title: 'KIP-62: Allow consumer to send heartbeats from a background thread', url: 'https://cwiki.apache.org/confluence/display/KAFKA/KIP-62%3A+Allow+consumer+to+send+heartbeats+from+a+background+thread', kind: 'spec' },
    { title: 'Gwen Shapira, Todd Palino, Rajini Sivaram, Krit Petty: Kafka: The Definitive Guide, 2nd edition', kind: 'book', locator: 'Chapter 4, "Kafka Consumers": consumer groups, rebalances, configuring consumers, commits and offsets' },
  ],
  review: { status: 'draft', on: '2026-12-06' },
})
