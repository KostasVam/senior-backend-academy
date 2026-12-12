import { code, defineIncident } from '@/content/define'

export default defineIncident({
  id: 'incident-outbox-publishing-stall',
  title: 'Orders are accepted but no order events reach downstream services',
  module: 'distributed-systems',
  subtopic: 'transactions-messaging',
  difficulty: 'advanced',
  tags: ['transactional-outbox', 'polling-publisher', 'poison-message', 'head-of-line-blocking', 'record-too-large', 'dead-letter'],

  alert:
    '**PagerDuty, 14:02 UTC:** `fulfilment-service` has consumed no messages from the Kafka topic `order-events` for 20 minutes during business hours. The shop is accepting orders at the usual rate (about 9 per second). Customers report that they receive no confirmation e-mail.',

  context: {
    summary:
      '`order-service` (Spring Boot 3, PostgreSQL) uses the transactional outbox pattern: every order change inserts a row into `outbox_event` in the same database transaction, about 12 rows per second. A separate deployment, `order-outbox-relay` (2 pods, of which one is active at a time through a PostgreSQL advisory lock), polls the table every 500 ms, publishes unpublished rows to the Kafka topic `order-events` keyed by order id, and marks them as published. `fulfilment-service` and `notification-service` consume the topic. Kafka brokers and clients are version 3.7.',
    graph: {
      nodes: [
        { id: 'client', kind: 'client', label: 'Shop and B2B portal', pos: [0, 140] },
        { id: 'orders', kind: 'service', label: 'order-service', instances: 6, pos: [220, 140] },
        { id: 'pg', kind: 'sql-db', label: 'PostgreSQL (orders, outbox_event)', pos: [440, 60] },
        { id: 'relay', kind: 'worker', label: 'order-outbox-relay (1 active of 2)', instances: 2, pos: [440, 220] },
        { id: 'kafka', kind: 'kafka', label: 'Kafka: order-events', pos: [680, 220] },
        { id: 'fulfil', kind: 'service', label: 'fulfilment-service', pos: [920, 140] },
        { id: 'notify', kind: 'service', label: 'notification-service', pos: [920, 300] },
        { id: 'mon', kind: 'monitoring', label: 'Prometheus, tracing', pos: [220, 320] },
      ],
      edges: [
        { id: 'e1', from: 'client', to: 'orders', kind: 'sync' },
        { id: 'e2', from: 'orders', to: 'pg', kind: 'sync', label: 'order + outbox row, one transaction' },
        { id: 'e3', from: 'relay', to: 'pg', kind: 'sync', label: 'poll every 500 ms' },
        { id: 'e4', from: 'relay', to: 'kafka', kind: 'async-publish' },
        { id: 'e5', from: 'kafka', to: 'fulfil', kind: 'consume' },
        { id: 'e6', from: 'kafka', to: 'notify', kind: 'consume' },
        { id: 'e7', from: 'mon', to: 'relay', kind: 'observes' },
      ],
    },
  },

  timeline: [
    { at: '11:20', text: 'order-service 6.4.0 deployed (rolling). No alerts.' },
    { at: '13:42', text: 'Last message received by fulfilment-service from order-events.' },
    { at: '14:02', text: 'Alert fires: no messages consumed for 20 minutes. On-call engineer paged.' },
    { at: '14:04', text: 'A colleague restarts both order-outbox-relay pods. fulfilment-service still receives nothing.' },
    { at: '14:05', text: 'The messaging platform team is asked in chat whether Kafka has a problem.' },
  ],

  evidence: [
    {
      category: 'kafka-metrics',
      caption: 'Rows inserted into the outbox table and events published to order-events, per minute.',
      exhibit: {
        id: 'event-flow',
        kind: 'series',
        title: 'Outbox rows written and events published',
        xLabel: 'minutes after 13:30',
        unit: 'per minute',
        series: [
          { name: 'outbox rows inserted', points: [[0, 715], [5, 722], [10, 718], [11, 721], [12, 724], [13, 719], [15, 716], [20, 725], [25, 720], [30, 723], [35, 717], [36, 721]] },
          { name: 'events published to order-events', points: [[0, 715], [5, 722], [10, 718], [11, 721], [12, 85], [13, 0], [15, 0], [20, 0], [25, 0], [30, 0], [35, 0], [36, 0]] },
        ],
        markers: [{ x: 32, label: 'alert' }],
      },
    },
    {
      category: 'resources',
      caption: 'CPU and heap of the active order-outbox-relay pod. Container restart count before 14:04: 0.',
      exhibit: {
        id: 'relay-resources',
        kind: 'series',
        title: 'order-outbox-relay (active pod) resources',
        xLabel: 'minutes after 13:30',
        unit: '% of limit',
        series: [
          { name: 'CPU', points: [[0, 9], [5, 10], [10, 9], [12, 8], [13, 3], [15, 3], [20, 4], [25, 3], [30, 3], [34, 31], [35, 4], [36, 3]] },
          { name: 'Heap used', points: [[0, 38], [5, 41], [10, 39], [12, 40], [13, 42], [15, 40], [20, 43], [25, 41], [30, 42], [34, 19], [35, 27], [36, 29]] },
        ],
        markers: [
          { x: 32, label: 'alert' },
          { x: 34, label: 'relay pods restarted' },
        ],
      },
    },
    {
      category: 'logs',
      caption: 'Log of the active relay pod from 13:42 to 14:06, with two counts over the same period.',
      exhibit: {
        id: 'relay-log',
        kind: 'code',
        language: 'plaintext',
        title: 'order-outbox-relay log',
        code: code`
          13:42:06.622 INFO  [scheduling-1] c.m.orders.outbox.OutboxRelay : Published 6 outbox events (last id 5512877)
          13:42:07.139 INFO  [scheduling-1] c.m.orders.outbox.OutboxRelay : Published 6 outbox events (last id 5512883)
          13:42:07.655 ERROR [scheduling-1] c.m.orders.outbox.OutboxRelay : Failed to publish outbox event 5512884 (Order ord-90417332, OrderPlaced), will retry
            java.util.concurrent.ExecutionException: org.apache.kafka.common.errors.RecordTooLargeException: The message is 1872375 bytes when serialized which is larger than 1048576, which is the value of the max.request.size configuration.
            Caused by: org.apache.kafka.common.errors.RecordTooLargeException: The message is 1872375 bytes when serialized which is larger than 1048576, which is the value of the max.request.size configuration.
          13:42:08.171 ERROR [scheduling-1] c.m.orders.outbox.OutboxRelay : Failed to publish outbox event 5512884 (Order ord-90417332, OrderPlaced), will retry
            java.util.concurrent.ExecutionException: org.apache.kafka.common.errors.RecordTooLargeException: The message is 1872375 bytes when serialized which is larger than 1048576, which is the value of the max.request.size configuration.
          13:42:08.687 ERROR [scheduling-1] c.m.orders.outbox.OutboxRelay : Failed to publish outbox event 5512884 (Order ord-90417332, OrderPlaced), will retry
            java.util.concurrent.ExecutionException: org.apache.kafka.common.errors.RecordTooLargeException: The message is 1872375 bytes when serialized which is larger than 1048576, which is the value of the max.request.size configuration.
            ... the same entry repeats about every 516 ms ...
          14:03:58.904 ERROR [scheduling-1] c.m.orders.outbox.OutboxRelay : Failed to publish outbox event 5512884 (Order ord-90417332, OrderPlaced), will retry
          14:04:21.310 INFO  [main] c.m.orders.outbox.OutboxRelayApplication : Started OutboxRelayApplication in 6.412 seconds (process running for 7.03)
          14:04:21.688 INFO  [scheduling-1] c.m.orders.outbox.LeaderLock : Acquired advisory lock 7240011 (outbox relay leader)
          14:04:21.907 ERROR [scheduling-1] c.m.orders.outbox.OutboxRelay : Failed to publish outbox event 5512884 (Order ord-90417332, OrderPlaced), will retry
            java.util.concurrent.ExecutionException: org.apache.kafka.common.errors.RecordTooLargeException: The message is 1872375 bytes when serialized which is larger than 1048576, which is the value of the max.request.size configuration.
          14:04:22.424 ERROR [scheduling-1] c.m.orders.outbox.OutboxRelay : Failed to publish outbox event 5512884 (Order ord-90417332, OrderPlaced), will retry
            ...

          $ grep -c "Failed to publish outbox event" relay-1342-1406.log
          2731
          $ grep -o "Failed to publish outbox event [0-9]*" relay-1342-1406.log | sort | uniq -c
             2731 Failed to publish outbox event 5512884
          $ grep -c "Published .* outbox events" relay-1342-1406.log
          2
        `,
      },
    },
    {
      category: 'db-metrics',
      caption: 'Number of unpublished rows in outbox_event and the age of the oldest unpublished row, sampled by an ad-hoc query over the database metrics history.',
      exhibit: {
        id: 'outbox-backlog',
        kind: 'series',
        title: 'outbox_event: unpublished rows and age of the oldest one',
        xLabel: 'minutes after 13:30',
        unit: 'rows / seconds',
        series: [
          { name: 'unpublished rows', points: [[0, 3], [5, 2], [10, 4], [12, 5], [13, 636], [15, 2076], [20, 5676], [25, 9276], [30, 12876], [35, 16476], [36, 17196]] },
          { name: 'age of oldest unpublished row (s)', points: [[0, 0.4], [5, 0.3], [10, 0.5], [12, 0.4], [13, 53], [15, 173], [20, 473], [25, 773], [30, 1073], [35, 1373], [36, 1433]] },
        ],
      },
    },
    {
      category: 'db-metrics',
      caption: 'Queries run by hand against the orders database at 14:06:00.',
      exhibit: {
        id: 'outbox-head',
        kind: 'code',
        language: 'sql',
        title: 'psql: state of outbox_event',
        code: code`
          orders=> SELECT count(*) AS unpublished, min(id) AS oldest_id, min(created_at) AS oldest_created,
                          now() - min(created_at) AS oldest_age
                   FROM outbox_event WHERE published_at IS NULL;
           unpublished | oldest_id |     oldest_created     |   oldest_age
          -------------+-----------+------------------------+-----------------
                 17196 |   5512884 | 2026-11-18 13:42:07+00 | 00:23:53.412877
          (1 row)

          orders=> SELECT id, aggregate_id, event_type, octet_length(payload) AS payload_bytes, created_at
                   FROM outbox_event WHERE published_at IS NULL ORDER BY id LIMIT 4;
             id    | aggregate_id | event_type  | payload_bytes |       created_at
          ---------+--------------+-------------+---------------+------------------------
           5512884 | ord-90417332 | OrderPlaced |       1872275 | 2026-11-18 13:42:07+00
           5512885 | ord-90417333 | OrderPlaced |          1846 | 2026-11-18 13:42:07+00
           5512886 | ord-90417298 | OrderPaid   |           412 | 2026-11-18 13:42:07+00
           5512887 | ord-90417334 | OrderPlaced |          2310 | 2026-11-18 13:42:07+00
          (4 rows)

          orders=> SELECT count(*) FILTER (WHERE octet_length(payload) > 1000000) AS over_1mb,
                          count(*) FILTER (WHERE octet_length(payload) > 100000)  AS over_100kb,
                          max(octet_length(payload)) FILTER (WHERE created_at < '2026-11-18 11:20+00') AS max_before_1120
                   FROM outbox_event WHERE created_at >= '2026-10-19';
           over_1mb | over_100kb | max_before_1120
          ----------+------------+-----------------
                  1 |         37 |           91388
          (1 row)

          orders=> SELECT jsonb_array_length(payload::jsonb -> 'lines') AS line_items FROM outbox_event WHERE id = 5512884;
           line_items
          ------------
                 4160
          (1 row)
        `,
      },
    },
    {
      category: 'code',
      caption: 'The publishing method of order-outbox-relay 1.9.0, deployed five weeks ago.',
      exhibit: {
        id: 'relay-code',
        kind: 'code',
        language: 'java',
        title: 'OutboxRelay.java',
        code: code`
          @Scheduled(fixedDelay = 500)
          public void publishPending() {
              if (!leaderLock.held()) {          // pg_try_advisory_lock: only one pod publishes
                  return;
              }
              // SELECT * FROM outbox_event WHERE published_at IS NULL ORDER BY id LIMIT 100
              List<OutboxEvent> batch = outbox.findUnpublished(100);
              int published = 0;
              for (OutboxEvent event : batch) {
                  try {
                      ProducerRecord<String, String> record =
                              new ProducerRecord<>("order-events", event.aggregateId(), event.payload());
                      producer.send(record).get(10, TimeUnit.SECONDS);
                      outbox.markPublished(event.id());      // UPDATE ... SET published_at = now()
                      published++;
                  } catch (Exception e) {
                      log.error("Failed to publish outbox event {} ({} {}, {}), will retry",
                              event.id(), event.aggregateType(), event.aggregateId(), event.eventType(), e);
                      return;   // keep events in order: stop at the first failure, try again on the next run
                  }
              }
              if (published > 0) {
                  log.info("Published {} outbox events (last id {})", published, batch.get(published - 1).id());
              }
          }
        `,
      },
    },
    {
      category: 'config',
      caption: 'Producer configuration logged by the relay at startup (selected lines) and the configuration of the topic as reported by the broker.',
      exhibit: {
        id: 'kafka-config',
        kind: 'code',
        language: 'plaintext',
        title: 'Relay producer configuration and topic configuration',
        code: code`
          14:04:15.871 INFO  [main] o.a.k.clients.producer.ProducerConfig : ProducerConfig values:
              acks = -1
              batch.size = 16384
              buffer.memory = 33554432
              compression.type = lz4
              delivery.timeout.ms = 120000
              enable.idempotence = true
              linger.ms = 0
              max.request.size = 1048576
              retries = 2147483647

          $ kafka-configs.sh --bootstrap-server kafka-1.internal:9092 --entity-type topics --entity-name order-events --describe --all | grep -E "max.message.bytes|min.insync.replicas|cleanup.policy"
            cleanup.policy=delete sensitive=false synonyms={DEFAULT_CONFIG:log.cleanup.policy=delete}
            max.message.bytes=1048588 sensitive=false synonyms={DEFAULT_CONFIG:message.max.bytes=1048588}
            min.insync.replicas=2 sensitive=false synonyms={STATIC_BROKER_CONFIG:min.insync.replicas=2, DEFAULT_CONFIG:min.insync.replicas=1}
        `,
      },
    },
    {
      category: 'traces',
      caption: 'Trace of one run of the relay\'s scheduled method at 14:05:12.',
      exhibit: {
        id: 'relay-trace',
        kind: 'trace',
        title: 'Trace c07e…51b, OutboxRelay.publishPending, 16.4 ms',
        spans: [
          { id: 'root', service: 'order-outbox-relay', op: 'OutboxRelay.publishPending', startMs: 0, durMs: 16.4 },
          { id: 'lock', parent: 'root', service: 'postgresql', op: 'SELECT pg_try_advisory_lock (held)', startMs: 0.3, durMs: 0.6 },
          { id: 'select', parent: 'root', service: 'postgresql', op: 'SELECT outbox_event WHERE published_at IS NULL ORDER BY id LIMIT 100 (100 rows, 2.1 MB)', startMs: 1.1, durMs: 13.8 },
          { id: 'send', parent: 'root', service: 'order-outbox-relay', op: 'order-events publish', startMs: 15.2, durMs: 0.7, error: true },
        ],
      },
    },
    {
      category: 'deploys',
      caption: 'Deployments and infrastructure changes relevant to this flow.',
      exhibit: {
        id: 'deploy-history',
        kind: 'deploys',
        title: 'Change history',
        entries: [
          { at: '12 Oct 10:05', service: 'order-outbox-relay', version: '1.9.0', summary: 'Publish in batches of 100 rows' },
          { at: 'Yesterday 15:10', service: 'fulfilment-service', version: '3.8.2', summary: 'Retry policy for the label printer integration' },
          { at: 'Today 08:45', service: 'kafka', version: '3.7.1', summary: 'No changes; last rolling upgrade three weeks ago' },
          { at: 'Today 11:20', service: 'order-service', version: '6.4.0', summary: 'B2B bulk ordering: raise the maximum number of line items per order from 200 to 5,000' },
        ],
      },
    },
    {
      category: 'kafka-metrics',
      caption: 'Kafka cluster and topic metrics at two points in time.',
      exhibit: {
        id: 'broker-health',
        kind: 'table',
        title: 'Kafka cluster (3 brokers)',
        columns: ['Metric', '13:30', '14:05'],
        rows: [
          ['UnderReplicatedPartitions', 0, 0],
          ['OfflinePartitionsCount', 0, 0],
          ['ActiveControllerCount', 1, 1],
          ['Produce request total time p99 (ms)', 6, 5],
          ['Failed produce requests per second (all topics)', 0, 0],
          ['order-events: messages in per second', 12, 0],
          ['order-events: sum of log end offsets', 412880112, 412888836],
          ['payment-events: messages in per second', 9.4, 9.6],
          ['Group fulfilment-service on order-events: total lag', 0, 0],
          ['Group notification-service on order-events: total lag', 0, 0],
        ],
      },
    },
    {
      category: 'db-metrics',
      caption: 'Unpublished outbox rows, age of the oldest one and events published per minute, 14:15 to 14:27, around the quarantine of row 5512884.',
      exhibit: {
        id: 'drain-after-quarantine',
        kind: 'series',
        title: 'outbox_event and order-events after the quarantine',
        xLabel: 'minutes after 14:15',
        unit: 'rows / seconds / per minute',
        series: [
          { name: 'unpublished rows', points: [[0, 23676], [5, 27276], [6, 21429], [7, 15585], [8, 9740], [9, 3896], [10, 4], [12, 3]] },
          { name: 'age of oldest unpublished row (s)', points: [[0, 1973], [5, 2273], [6, 1786], [7, 1299], [8, 812], [9, 325], [10, 0.4], [12, 0.3]] },
          { name: 'events published per minute', points: [[0, 0], [4, 0], [5, 6565], [6, 6565], [7, 6565], [8, 6565], [9, 4616], [10, 720], [12, 720]] },
        ],
        markers: [{ x: 5, label: 'quarantine transaction committed (2 rows moved)', kind: 'event' }],
      },
    },
    {
      category: 'logs',
      caption: 'Topic change, relay log after the restart with the larger producer limit, and the outbox state at 14:30.',
      exhibit: {
        id: 'after-raise-limits',
        kind: 'code',
        language: 'plaintext',
        title: 'Raising the size limits: commands, relay log, outbox state',
        code: code`
          $ kafka-configs.sh --bootstrap-server kafka-1.internal:9092 --entity-type topics --entity-name order-events --alter --add-config max.message.bytes=4194304
          Completed updating config for topic order-events.

          # order-outbox-relay redeployed with max.request.size = 4194304
          14:24:10.977 INFO  [scheduling-1] c.m.orders.outbox.LeaderLock : Acquired advisory lock 7240011 (outbox relay leader)
          14:24:11.402 INFO  [scheduling-1] c.m.orders.outbox.OutboxRelay : Published 100 outbox events (last id 5512983)
          14:24:12.318 INFO  [scheduling-1] c.m.orders.outbox.OutboxRelay : Published 100 outbox events (last id 5513083)
            ... about 110 events per second until the backlog is gone ...
          14:29:22.705 INFO  [scheduling-1] c.m.orders.outbox.OutboxRelay : Published 7 outbox events (last id 5546911)

          orders=> SELECT count(*) AS unpublished, now() - min(created_at) AS oldest_age FROM outbox_event WHERE published_at IS NULL;
           unpublished |   oldest_age
          -------------+-----------------
                     4 | 00:00:00.371204
          (1 row)
        `,
      },
    },
    {
      category: 'logs',
      caption: 'Relay log after the row was deleted, a fulfilment-service log line from 14:31, and a reconciliation query run at 15:00.',
      exhibit: {
        id: 'after-delete-row',
        kind: 'code',
        language: 'plaintext',
        title: 'After DELETE FROM outbox_event WHERE id = 5512884',
        code: code`
          14:20:00.611 INFO  [scheduling-1] c.m.orders.outbox.OutboxRelay : Published 100 outbox events (last id 5512984)
            ... the backlog drains by 14:24:41 ...

          # fulfilment-service
          14:31:07.250 WARN  [order-events-0] c.m.fulfil.OrderEventHandler : Ignoring OrderApproved for unknown order ord-90417332 (no OrderPlaced seen)

          orders=> SELECT o.id, o.status, o.created_at FROM orders o
                   LEFT JOIN fulfilment_ref f ON f.order_id = o.id
                   WHERE o.created_at >= '2026-11-18 13:00+00' AND o.status = 'CONFIRMED' AND f.order_id IS NULL;
                id      |  status   |       created_at
          --------------+-----------+------------------------
           ord-90417332 | CONFIRMED | 2026-11-18 13:42:07+00
          (1 row)
        `,
      },
    },
    {
      category: 'db-metrics',
      caption: 'Outbox state at 14:40 and a fulfilment-service log excerpt, after a relay build using SELECT ... FOR UPDATE SKIP LOCKED was deployed to 6 active pods at 14:20.',
      exhibit: {
        id: 'after-skip-locked',
        kind: 'code',
        language: 'plaintext',
        title: 'Six relays with FOR UPDATE SKIP LOCKED: outbox state and consumer log',
        code: code`
          orders=> SELECT count(*) AS unpublished, min(id), max(id), now() - min(created_at) AS oldest_age
                   FROM outbox_event WHERE published_at IS NULL;
           unpublished |   min   |   max   |   oldest_age
          -------------+---------+---------+-----------------
                   100 | 5512884 | 5512983 | 00:57:53.120554
          (1 row)

          orders=> SELECT count(DISTINCT s.aggregate_id) AS orders_with_later_events_published
                   FROM outbox_event s JOIN outbox_event l ON l.aggregate_id = s.aggregate_id AND l.id > s.id
                   WHERE s.published_at IS NULL AND l.published_at IS NOT NULL;
           orders_with_later_events_published
          ------------------------------------
                                           41
          (1 row)

          # fulfilment-service, 14:20 to 14:40
          $ grep -c "for unknown order" fulfilment-1420-1440.log
          41
          14:20:03.118 WARN  [order-events-7] c.m.fulfil.OrderEventHandler : Ignoring OrderPaid for unknown order ord-90417333 (no OrderPlaced seen)
        `,
      },
    },
  ],

  initialEvidence: ['event-flow', 'relay-resources'],
  budgetMinutes: 30,

  steps: [
    {
      id: 'relay-logs',
      label: 'Read the log of the active order-outbox-relay pod',
      costMinutes: 3,
      reveals: ['relay-log'],
      kind: 'logs',
      value: 'key',
      rationale: 'The component between "rows are written" and "events are published" is the relay, and its log states the failure: the same row id fails with the same non-retriable exception about twice a second, 2,731 times, and nothing else has been published since. One distinct id among thousands of errors is the important detail.',
    },
    {
      id: 'outbox-state',
      label: 'Query the outbox table: backlog size, oldest unpublished row and its payload',
      costMinutes: 4,
      reveals: ['outbox-backlog', 'outbox-head'],
      kind: 'metrics',
      value: 'key',
      rationale: 'Shows the shape of the stall. The backlog grows at exactly the insert rate, the oldest unpublished row has not changed for 24 minutes, and that row is three orders of magnitude larger than its neighbours: 1.87 MB for an order with 4,160 line items, the only row over 1 MB in a month.',
    },
    {
      id: 'relay-code-config',
      label: 'Read the relay\'s publishing code and the Kafka producer and topic configuration',
      costMinutes: 6,
      reveals: ['relay-code', 'kafka-config'],
      kind: 'config',
      value: 'key',
      rationale: 'Explains why one bad row stops everything: the loop returns at the first failure and the next run selects the same row first, with no attempt limit and no distinction between transient and permanent errors. The configuration shows the 1 MB limits on both the producer and the topic, which matters for choosing a mitigation.',
    },
    {
      id: 'deploys',
      label: 'Review recent changes to the services in this flow',
      costMinutes: 2,
      reveals: ['deploy-history'],
      kind: 'deploys',
      value: 'supporting',
      rationale: 'Explains where a 1.87 MB event came from: since 11:20 an order may have 5,000 line items instead of 200. The relay itself has not changed in five weeks, which tells you the weakness was already there.',
    },
    {
      id: 'relay-trace',
      label: 'Open a trace of one run of the relay',
      costMinutes: 3,
      reveals: ['relay-trace'],
      kind: 'traces',
      value: 'supporting',
      rationale: 'Shows that the publish span fails in under a millisecond, before any network call, and that the database query is quick. It supports the conclusion that neither Kafka nor PostgreSQL is slow, but the exception text had already said the check is the client\'s own.',
    },
    {
      id: 'kafka-health',
      label: 'Check Kafka broker health and the metrics of the order-events topic',
      costMinutes: 5,
      reveals: ['broker-health'],
      kind: 'broker',
      value: 'low',
      rationale: '"No events" makes Kafka the reflexive suspect. The brokers are healthy, another topic receives traffic normally and the consumers have no lag: there is simply nothing arriving. It rules the platform out, yet a look at the relay log would have done the same in less time.',
    },
    {
      id: 'restart-relay',
      label: 'Restart the relay pods again and watch the publish rate',
      costMinutes: 5,
      reveals: [],
      kind: 'other',
      value: 'misleading',
      rationale: 'This was done at 14:04 and changed nothing. The state that blocks the relay is a row in the database, not anything held in the process, so a fresh process selects the same row first.',
    },
    {
      id: 'scale-relay',
      label: 'Scale order-outbox-relay from 2 to 6 pods to work through the backlog',
      costMinutes: 6,
      reveals: [],
      kind: 'other',
      value: 'misleading',
      rationale: 'A growing backlog suggests a throughput problem, but throughput is zero, not low. Only the pod holding the advisory lock publishes, and any pod that takes over starts with the same row.',
    },
    {
      id: 'consumer-side',
      label: 'Investigate fulfilment-service with its team: consumer logs, group state, recent release',
      costMinutes: 8,
      reveals: [],
      kind: 'logs',
      value: 'low',
      rationale: 'The alert came from the consumer, so it is natural to start there, and yesterday\'s release looks suspicious. The first graph already shows that events stopped being published; a consumer cannot consume what was never produced.',
    },
  ],

  hypotheses: [
    {
      id: 'head-of-line-poison',
      statement:
        'The relay publishes strictly in id order and retries a failed row without limit, so one row that can never be published (its payload exceeds max.request.size) blocks every row behind it.',
      verdict: 'root',
      why: 'All 2,731 errors concern row 5512884, whose payload is 1,872,275 bytes against a 1,048,576-byte limit; the error is deterministic, so retrying cannot succeed. The code returns at the first failure and selects the same row again 500 ms later. Unpublished rows grow at the full insert rate and the oldest unpublished row has not changed since 13:42:07.',
    },
    {
      id: 'bulk-order-size',
      statement: 'order-service 6.4.0 allows orders with up to 5,000 line items, and the OrderPlaced event embeds every line, so an event larger than 1 MB became possible.',
      verdict: 'contributing',
      why: 'This is the trigger: the offending order has 4,160 lines, and before 11:20 the largest payload in a month was 91 kB. It is not the root cause. An outbox relay will sooner or later meet a row it cannot publish, for size, serialisation or authorisation reasons, and it must not answer by stopping all other events.',
    },
    {
      id: 'kafka-unavailable',
      statement: 'Kafka or the order-events topic is unavailable or rejecting writes.',
      verdict: 'wrong',
      why: 'The brokers report no offline or under-replicated partitions and no failed produce requests, and `payment-events` receives traffic normally. The exception is raised by the producer\'s own size check: the publish span fails in 0.7 ms without a network call. An unavailable cluster would show `TimeoutException` or `NotEnoughReplicasException` instead.',
    },
    {
      id: 'relay-down',
      statement: 'The relay is not running: it crashed or lost its leader lock, so nobody is polling the outbox.',
      verdict: 'wrong',
      why: 'The relay had no restarts before the manual one, holds the advisory lock, and logs an attempt about every 516 ms. It is running; it is doing the same failing thing repeatedly.',
    },
    {
      id: 'relay-too-slow',
      statement: 'The relay cannot keep up with the write volume and the backlog is a throughput problem.',
      verdict: 'wrong',
      why: 'The publish rate fell from 720 per minute to zero within one minute, not gradually, while the insert rate stayed flat and relay CPU dropped to 3%. A slow relay publishes fewer events; this one publishes none.',
    },
    {
      id: 'consumers-stuck',
      statement: 'fulfilment-service and notification-service stopped consuming after yesterday\'s fulfilment release.',
      verdict: 'wrong',
      why: 'Both consumer groups have zero lag and the topic\'s log end offsets have not advanced since 13:42. They are caught up; there is nothing new to read. Two independent consumers also stopped at the same second.',
    },
  ],

  mitigations: [
    {
      id: 'quarantine-row',
      text: 'In one transaction, move row 5512884 and any later rows for order ord-90417332 to a quarantine table; let the relay drain; hand that order to fulfilment manually',
      effect: 'resolves',
      why: 'The relay\'s next run starts with a publishable row and works through the backlog of about 27,000 rows within a few minutes. The oversized event is preserved for repair instead of lost. Moving the rows that exist at 14:20 is not enough to keep that order\'s events from being published without its `OrderPlaced`: order-service keeps writing events for it. The relay therefore also skips quarantined aggregates (`aggregate_id NOT IN (SELECT aggregate_id FROM outbox_quarantine)`), so later rows of ord-90417332 wait in `outbox_event` until the repair republishes the order in sequence. Warn consumer teams about the burst.',
      consequence:
        'At 14:20 one transaction copies row 5512884 and the one later row of order ord-90417332 into `outbox_quarantine` and deletes them from `outbox_event`. The relay\'s select is reloaded, without a restart, with the filter `aggregate_id NOT IN (SELECT aggregate_id FROM outbox_quarantine)`. The fulfilment team is given the order to handle by hand.',
      evidence: ['drain-after-quarantine'],
    },
    {
      id: 'raise-limits',
      text: 'Raise max.message.bytes on the topic and max.request.size on the relay producer to 4 MB, then restart the relay',
      effect: 'reduces',
      why: 'The stuck row becomes publishable and the queue drains. It needs two coordinated changes (raise the topic limit first, otherwise the broker may reject the batch once the client lets it through; the broker checks the compressed batch, so whether it does depends on how well the payload compresses) and a check that consumers cope with a 1.9 MB message. The relay still stops completely at the next row it cannot publish.',
      consequence:
        '`max.message.bytes` on `order-events` is raised to 4 MiB, then the relay is redeployed with `max.request.size` = 4 MiB; it is publishing again at 14:24.',
      evidence: ['after-raise-limits'],
    },
    {
      id: 'restart-relay',
      text: 'Restart the relay pods',
      effect: 'neutral',
      why: 'Already tried at 14:04. The new process reads the same oldest row and fails identically.',
      consequence:
        'Both relay pods restart. One acquires the advisory lock within a second and starts polling the outbox again.',
    },
    {
      id: 'scale-relay',
      text: 'Scale the relay from 2 to 6 pods',
      effect: 'neutral',
      why: 'One pod holds the leader lock and the others return immediately. Whichever pod is active begins with row 5512884.',
      consequence:
        'Four more relay pods start. Each tries the advisory lock every 500 ms; the pod that already holds it keeps it.',
    },
    {
      id: 'rollback-orders',
      text: 'Roll order-service back to 6.3.x so that large orders can no longer be created',
      effect: 'neutral',
      why: 'It prevents a second oversized event, which is worth doing later, but the row that blocks the relay is already committed. Publishing stays at zero after the rollback.',
      consequence:
        'order-service 6.3.4 is rolled out; orders with more than 200 line items are rejected again. The relay is not touched.',
    },
    {
      id: 'delete-row',
      text: 'Delete row 5512884 from outbox_event so that the relay can continue',
      effect: 'harmful',
      why: 'The relay recovers and the event is gone for good. Order ord-90417332 exists in the database, was confirmed to a business customer, and no downstream service will ever hear of it. The outbox exists to prevent exactly that silent divergence; removing a row from the queue must always leave it somewhere a person will see it.',
      consequence:
        'At 14:20 row 5512884 is deleted from `outbox_event`. Nothing else is changed.',
      evidence: ['after-delete-row'],
    },
    {
      id: 'skip-locked-relays',
      text: 'Deploy a relay build in which all pods publish concurrently with SELECT ... FOR UPDATE SKIP LOCKED, so that other pods work past the stuck row',
      effect: 'harmful',
      why: 'The head batch of 100 rows is always locked together with the poison row, by whichever pod selects it, and that pod fails at the first row and publishes none of them. Between that pod\'s runs the locks are released, so the other pods also select the head batch and fail on it; they get past it only while a failing pod holds the lock, which makes the drain slower than it first looks. The other pods skip those 100 rows and publish everything after them. The backlog shrinks to 100 rows, but 99 healthy events stay stuck while later events of the same orders go out, so consumers see `OrderPaid` before `OrderPlaced`. Concurrent relays reorder one aggregate\'s events even without a poison row: a two-relay test on PostgreSQL 17 published one order\'s events as v2, v3, v4, v1. The poison row is still there.',
      consequence:
        'At 14:20 six relay pods start with the new build. Each selects up to 100 unpublished rows in id order with `FOR UPDATE SKIP LOCKED` and publishes them.',
      evidence: ['after-skip-locked'],
    },
  ],

  fixes: [
    {
      id: 'poison-handling',
      text: 'Give the relay a failure policy: classify errors, retry transient ones with backoff, and after a bounded number of attempts move a permanently failing row to a dead-letter table with an alert, holding back later rows of the same aggregate only',
      quality: 'root',
      why: 'The ordering guarantee consumers need is per order, since the topic is keyed by order id, not across all orders. Blocking only the affected aggregate keeps that guarantee and lets everyone else proceed. A dead-letter table with an owner and an alert turns "the system is down" into "one order needs attention".',
    },
    {
      id: 'oldest-age-alert',
      text: 'Alert on the age of the oldest unpublished outbox row (and on the backlog size), with a threshold of a minute or two',
      quality: 'defense',
      why: 'This single number is the health of an outbox: it is near zero when the relay works and rises linearly for any reason it does not. Here it would have paged at about 13:44 from the producing side, instead of 20 minutes later through a downstream team\'s silence alert.',
    },
    {
      id: 'bound-event-size',
      text: 'Bound event size where the row is written: validate the payload size in order-service, and publish large orders as a reference to the stored order (claim check) or as a thin event',
      quality: 'defense',
      why: 'Rejecting or reshaping an unpublishable event inside the business transaction is far cheaper than discovering it in the relay. A thin `OrderPlaced` with an order id and a version is also a more stable contract than one that grows with the order.',
    },
    {
      id: 'limit-contract-test',
      text: 'Add a test that creates a maximum-size order and publishes its event through a real broker with production limits',
      quality: 'defense',
      why: 'Release 6.4.0 raised a business limit by a factor of 25 without anyone checking the limits downstream of it. A test at the boundary would have failed in the pipeline with the same `RecordTooLargeException`.',
    },
    {
      id: 'raise-limits-only',
      text: 'Set the producer and topic size limits to 10 MB and leave the relay as it is',
      quality: 'cosmetic',
      why: 'It removes today\'s instance and keeps the design in which any unpublishable row halts all events. Large messages also cost broker memory, replication time and consumer fetch capacity on every hop.',
    },
    {
      id: 'mark-and-move-on',
      text: 'Send asynchronously and mark every row as published right after send() without waiting for the result, so the relay can never block',
      quality: 'harmful',
      why: 'The relay would indeed never block, because it would no longer know whether anything was published. A rejected or timed-out record is marked as done and lost, which gives up the at-least-once guarantee that is the whole reason for the outbox.',
    },
  ],

  notesRubric: [
    { id: 'mechanism', text: 'Explains the stall: strict ordering plus unbounded retry of a deterministic failure blocks the whole queue behind one row', weight: 3, level: 'must' },
    { id: 'evidence', text: 'Cites one distinct row id across all errors, the payload size against the 1 MB limit, and the unchanged oldest unpublished row', weight: 2, level: 'must' },
    { id: 'trigger-vs-cause', text: 'Separates the trigger (bulk orders made a large event possible) from the cause (no poison handling in the relay)', weight: 2, level: 'senior' },
    { id: 'rules-out-kafka', text: 'Rules out Kafka, the consumers and relay capacity with specific evidence, including that the size check is client-side', weight: 2, level: 'senior' },
    { id: 'safe-mitigation', text: 'Chooses a mitigation that preserves the event (quarantine, not delete) and considers later events of the same order', weight: 2, level: 'senior' },
    { id: 'ordering-scope', text: 'Discusses which ordering guarantee is really required (per aggregate) and what skipping costs', weight: 1, level: 'staff' },
    { id: 'monitoring', text: 'Proposes monitoring the age of the oldest unpublished row', weight: 1, level: 'staff' },
  ],

  debrief: {
    narrative:
      'The outbox did its part: every order and its event row were committed together, which is why the shop kept working and no event was lost. The problem was in the second half of the pattern, the relay.\n\nAt 13:42:07 a business customer placed an order with 4,160 line items, possible since release 6.4.0 raised the limit from 200 to 5,000. Its `OrderPlaced` event embeds every line and is 1.87 MB of JSON. The Kafka producer checks the size of each record against `max.request.size` (1 MB by default) before the record is batched or compressed, and fails the send immediately with `RecordTooLargeException`. No request reached a broker, which is why the brokers show no failed produce requests. The lz4 compression already configured does not help, because this check uses the uncompressed size; the topic has a limit of the same size on its side (`max.message.bytes`), which the broker applies to the record batch after compression.\n\nThe relay treats every failure alike: log, stop the batch, try again in 500 ms. For a broker that is briefly unavailable that is the right behaviour and it is what protects ordering. For a failure that is a property of the row it is an infinite loop. The next run selects the oldest unpublished row, which is the same row, and fails again, 2,731 times by 14:06. Behind it 17,000 perfectly good events waited, growing by 720 per minute.\n\nRestarting or scaling the relay could not help, because the blocking state is a committed row. The useful move is to take that row out of the path without losing it.',
    idealPath: ['relay-logs', 'outbox-state', 'relay-code-config', 'deploys'],
    prevention:
      '- Decide the relay\'s failure policy explicitly. Transient errors: retry with backoff. Permanent errors: bounded attempts, then a dead-letter table with an alert and an owner. Never retry forever, never drop silently.\n- Scope ordering to what consumers need. With events keyed by aggregate id, hold back only the aggregate whose event failed; skipping it does not reorder anyone else.\n- Monitor the age of the oldest unpublished row. It is the one metric that detects every kind of relay stall, including ones nobody has thought of.\n- Enforce size limits at write time and keep them consistent along the path: application validation, producer `max.request.size`, topic `max.message.bytes`, consumer fetch settings. Prefer thin events or a claim check for payloads that grow with user data.\n- When a business limit changes by an order of magnitude, test the largest case end to end.',
    interviewAngle:
      'The outbox pattern is a common design answer, and this incident is the follow-up question: "what happens when the relay cannot publish a row?". Strong answers recognise head-of-line blocking from the evidence (one id, thousands of identical errors, backlog growing at the insert rate), distinguish transient from permanent failures, and discuss the trade-off between ordering and availability precisely: global order is rarely needed, per-aggregate order usually is, and a dead-letter path has to keep later events of the same aggregate back. They mitigate without destroying data and name the age of the oldest unpublished row as the alert to have. The same reasoning applies to a CDC-based relay, where an oversized record fails the connector task instead.',
  },

  references: [
    { title: 'Microservices.io: Pattern: Transactional outbox', url: 'https://microservices.io/patterns/data/transactional-outbox.html', kind: 'article' },
    { title: 'Microservices.io: Pattern: Polling publisher', url: 'https://microservices.io/patterns/data/polling-publisher.html', kind: 'article' },
    { title: 'Apache Kafka documentation: producer configuration (max.request.size)', url: 'https://kafka.apache.org/documentation/#producerconfigs', kind: 'official' },
    { title: 'Apache Kafka documentation: topic configuration (max.message.bytes)', url: 'https://kafka.apache.org/documentation/#topicconfigs', kind: 'official' },
    { title: 'Gregor Hohpe, Bobby Woolf: Enterprise Integration Patterns', kind: 'book', locator: 'Chapter 4, "Dead Letter Channel"; chapter 8, "Claim Check"' },
  ],
  lab: {
    startingHypotheses: [
      'Kafka or the order-events topic is down or rejecting writes.',
      'fulfilment-service broke in yesterday\'s release and stopped consuming.',
      'The outbox relay has crashed or lost its leader lock, so nobody is publishing.',
      'The relay cannot keep up with the write volume.',
      'The relay is stuck on something specific in the outbox table.',
      'The order-service release this morning stopped writing outbox rows.',
    ],
    misleading: [
      {
        exhibit: 'broker-health',
        explanation:
          '"order-events: messages in per second" fell from 12 to 0, which looks like a topic that has stopped accepting writes. It is zero because nothing is sent to it. The brokers have no failed produce requests and no offline partitions, `payment-events` flows normally, and both consumer groups have zero lag: downstream sees a gap, not errors.',
      },
      {
        exhibit: 'relay-log',
        explanation:
          'The exception is `org.apache.kafka.common.errors.RecordTooLargeException`, which reads as "Kafka rejected the record". This message is the producer\'s own check against `max.request.size`, made on the uncompressed size before anything is sent (the publish span fails in 0.7 ms). A rejection by the broker carries a different message: "The request included a message larger than the max message size the server will accept."',
      },
    ],
    recovery: {
      signals:
        'The age of the oldest unpublished row falls from about 2,270 s to under a second within five minutes of the quarantine, and the unpublished count returns to single digits. The relay publishes about 6,500 events per minute while it drains, then 720 per minute, matching inserts. `order-events` messages in rise again, and both consumer groups show a short lag spike that clears. Keep watching three things. First, per-order order: a single relay draining in id order keeps each order\'s events in sequence, the later row of ord-90417332 is in quarantine, and every row written for that order afterwards (an `OrderApproved` is expected) stays in `outbox_event`, excluded by the relay filter, until the repair republishes the order\'s events in sequence. Count those held rows separately (`WHERE aggregate_id IN (SELECT aggregate_id FROM outbox_quarantine)`) and leave them out of the oldest-row age, or they will hold that alert up. Second, duplicates: a relay that crashes between send and mark republishes, so consumers must deduplicate by event id. Third, the quarantine table, which must reach zero rows through repair and republication, not deletion.',
      rootCause:
        'The quarantine removes this row, not the defect. The relay still retries any failure without limit and stops all publishing behind it. The next row it cannot publish, for size, serialisation or authorisation reasons, stalls everything again; raising the size limits only moves that threshold. Recovery is complete when the relay classifies errors, dead-letters a permanently failing row after bounded attempts while holding back only that aggregate, and alerts on the age of the oldest unpublished row. The oversized order also needs an event shape that fits, a thin event or a claim check, before it can be republished.',
    },
    rubric: {
      evidence: [
        {
          id: 'one-row-id',
          text: 'Shows that all 2,731 failures concern one row (5512884) and that its payload, 1,872,275 bytes, exceeds the 1,048,576-byte max.request.size',
          weight: 3,
          level: 'must',
        },
        {
          id: 'backlog-shape',
          text: 'Uses the backlog shape: unpublished rows growing at the full insert rate (720 per minute) and the oldest unpublished row unchanged since 13:42:07',
          weight: 2,
          level: 'must',
        },
        {
          id: 'gap-not-errors',
          text: 'Notes that consumers have zero lag and no errors and the topic\'s log end offsets stopped: downstream sees a gap, not a failure',
          weight: 1,
          level: 'senior',
        },
      ],
      reasoning: [
        {
          id: 'client-side-check',
          text: 'Explains that the size check is in the producer, on the uncompressed record, so broker health is irrelevant and lz4 compression does not help',
          weight: 2,
          level: 'must',
        },
        {
          id: 'head-of-line',
          text: 'Explains head-of-line blocking: strict id order plus unbounded retry of a deterministic failure, which restarts and more relay pods cannot change',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'ordering-scope',
          text: 'Identifies the ordering consumers need (per order, since events are keyed by order id) and why SKIP LOCKED concurrency or deletion breaks it',
          weight: 2,
          level: 'staff',
        },
      ],
      recovery: [
        {
          id: 'preserve-event',
          text: 'Removes the row from the path without losing it (quarantine, not delete) and keeps every later event of the same order out of the relay, including events written after the quarantine, until the repair is done',
          weight: 3,
          level: 'must',
        },
        {
          id: 'verify-drain',
          text: 'Verifies recovery with the age of the oldest unpublished row and the publish rate, and warns consumer teams about the burst',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'idempotent-consumers',
          text: 'Checks that consumers deduplicate by event id, since a relay restart during the drain republishes a batch',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'repair-order',
          text: 'Plans the repair of the quarantined order (thin event or claim check, then republish in order) with an owner',
          weight: 1,
          level: 'staff',
        },
      ],
    },
    postmortem: {
      contributing:
        '- The relay retried every failure without limit and stopped at the first one, so a single row it could never publish blocked all events behind it.\n- The relay did not distinguish transient errors (broker unavailable) from permanent ones (record too large).\n- `OrderPlaced` embedded every line item, so event size grew with order size, and the 1 MiB producer and topic limits were not checked when order-service 6.4.0 raised the line-item limit from 200 to 5,000.\n- There was no dead-letter path with an owner, so the only choices under pressure were to delete the row or wait.\n- Nobody monitored the outbox itself; the first signal was a downstream team\'s silence alert.',
      detection:
        'Detection came 20 minutes after the stall, from `fulfilment-service` noticing that it had consumed nothing. The producing side had the decisive signal all along: the age of the oldest unpublished row rose linearly from 13:42:07, and an alert at 60 to 120 s would have paged at about 13:44. A count of relay publish failures per row id would have named the row.',
      actions:
        '- Relay failure policy: classify errors, retry transient ones with backoff, dead-letter a permanently failing row after bounded attempts and hold back only its aggregate, with an alert and an owner.\n- Alert on the age of the oldest unpublished outbox row and on the backlog size.\n- Bound event size where the row is written; use a thin event or a claim check for large orders.\n- A boundary test that publishes the largest allowed order through a broker with production limits.\n- Write down the ordering guarantee consumers rely on (per order) and keep a single publisher per aggregate.',
    },
  },
  review: {
    status: 'reviewed',
    method: 'docs',
    on: '2026-12-12',
    by: 'second-model',
    checks: ['claims', 'references'],
    fingerprint: 'e319cc177fe57394',
    limitations:
      'Enrichment (P7B.3) reviewed by an independent model against Kafka producer and broker size limits; serialized size observed with kafka-clients 3.7.0 and 4.1.0; reordering matched to experiments/outbox on PostgreSQL 17.2; consistency script rerun; findings applied and re-reviewed. No human review.',
  },
})
