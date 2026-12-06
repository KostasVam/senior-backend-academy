import { code, defineIncident } from '@/content/define'

export default defineIncident({
  id: 'incident-kafka-duplicate-processing',
  title: 'A few dozen customers are charged twice for one order',
  module: 'kafka',
  subtopic: 'delivery-semantics',
  difficulty: 'advanced',
  tags: ['at-least-once', 'idempotency', 'offset-commit', 'rebalance', 'rolling-deployment', 'deduplication'],

  alert:
    '**Finance reconciliation, Wednesday 13:05 UTC:** the settlement check found 27 orders today with two successful card captures for the same amount. Looking back, 69 orders in the last three days are affected, out of about 1.3 million captures. Customer support has 14 open tickets about double charges.',

  context: {
    summary:
      '`order-service` publishes an `OrderConfirmed` event to the Kafka topic `order-confirmed` (24 partitions, about 12 events per second at peak) when a customer confirms an order. `payment-capture` (6 pods, consumer group `payment-capture`, a plain `KafkaConsumer` loop per pod) consumes the events, captures the previously authorised amount through the HTTP API of an external payment provider (fictional, called PSP below), and stores a row in its `captures` table. Brokers and clients run Apache Kafka 3.7. `payment-capture` is deployed with a Kubernetes rolling update several times a week.',
    graph: {
      nodes: [
        { id: 'client', kind: 'client', label: 'Shop front end', pos: [0, 140] },
        { id: 'orders', kind: 'service', label: 'order-service', instances: 4, pos: [220, 140] },
        { id: 'kafka', kind: 'kafka', label: 'Kafka: order-confirmed (24 partitions)', pos: [440, 140] },
        { id: 'capture', kind: 'worker', label: 'payment-capture (6 pods)', instances: 6, pos: [680, 140] },
        { id: 'psp', kind: 'external', label: 'Payment provider (external API)', pos: [920, 60] },
        { id: 'pg', kind: 'sql-db', label: 'PostgreSQL (captures)', pos: [920, 220] },
        { id: 'mon', kind: 'monitoring', label: 'Prometheus, lag exporter, tracing', pos: [440, 290] },
      ],
      edges: [
        { id: 'e1', from: 'client', to: 'orders', kind: 'sync' },
        { id: 'e2', from: 'orders', to: 'kafka', kind: 'async-publish', label: 'OrderConfirmed' },
        { id: 'e3', from: 'kafka', to: 'capture', kind: 'consume', label: 'group payment-capture' },
        { id: 'e4', from: 'capture', to: 'psp', kind: 'sync', label: 'POST /v1/captures' },
        { id: 'e5', from: 'capture', to: 'pg', kind: 'sync', label: 'INSERT capture' },
        { id: 'e6', from: 'mon', to: 'kafka', kind: 'observes' },
      ],
    },
  },

  timeline: [
    { at: 'Mon 16 Nov 14:30', text: 'First support ticket: "charged twice for order ord-7541873". Refunded by hand, treated as a one-off.' },
    { at: 'Tue 17 Nov 17:10', text: 'Four more tickets of the same kind. Support escalates to the payments team.' },
    { at: 'Wed 18 Nov 13:05', text: 'Reconciliation reports 27 double captures for today and 69 for the last three days.' },
    { at: 'Wed 18 Nov 13:20', text: 'Payments team lead asks whether order-service should "switch on exactly-once" for its producer.' },
  ],

  evidence: [
    {
      category: 'db-metrics',
      caption: 'Result of a query on the captures table: events with more than one capture row, grouped by the 10-minute window of the second capture. Windows are in UTC.',
      exhibit: {
        id: 'duplicate-report',
        kind: 'table',
        title: 'captures: events captured more than once, Mon 16 to Wed 18 Nov',
        columns: ['Window of the second capture', 'Captures in the window', 'Events captured twice', 'Events captured three or more times'],
        rows: [
          ['Mon 16 Nov 10:10 to 10:20', 7104, 20, 0],
          ['Mon 16 Nov 10:20 to 10:30', 7236, 3, 0],
          ['Tue 17 Nov 15:30 to 15:40', 6912, 4, 0],
          ['Tue 17 Nov 15:40 to 15:50', 6877, 15, 0],
          ['Wed 18 Nov 11:00 to 11:10', 7215, 18, 0],
          ['Wed 18 Nov 11:10 to 11:20', 7180, 9, 0],
          ['All other windows', 1254318, 0, 0],
        ],
      },
    },
    {
      category: 'db-metrics',
      caption: 'Rows of the captures table for two of the orders affected today.',
      exhibit: {
        id: 'capture-rows',
        kind: 'table',
        title: 'captures: rows for ord-7719402 and ord-7719409',
        columns: ['id', 'order_id', 'event_id', 'provider_capture_id', 'amount', 'created_at (UTC)'],
        rows: [
          ['5d0e61f4-…', 'ord-7719402', 'e7c1a9d2-5b1f-4c7e-9a50-3f2d8b6a4c11', 'cap_9f3k2m7q', '84.90 EUR', '2026-11-18 11:03:04.249'],
          ['91b7c20a-…', 'ord-7719402', 'e7c1a9d2-5b1f-4c7e-9a50-3f2d8b6a4c11', 'cap_2h8w4x1d', '84.90 EUR', '2026-11-18 11:03:56.029'],
          ['c3a84e17-…', 'ord-7719409', '4a90d3be-7f26-4d18-b5c1-9e02a7f6d355', 'cap_7t1v5n0r', '129.00 EUR', '2026-11-18 11:03:06.530'],
          ['08f2b7d9-…', 'ord-7719409', '4a90d3be-7f26-4d18-b5c1-9e02a7f6d355', 'cap_4c6y9k3s', '129.00 EUR', '2026-11-18 11:03:56.161'],
        ],
      },
    },
    {
      category: 'deploys',
      caption: 'Deployments of the services in this flow since Monday. Each payment-capture rollout replaces its 6 pods one at a time and takes about 10 minutes.',
      exhibit: {
        id: 'deploy-history',
        kind: 'deploys',
        title: 'Deployment history',
        entries: [
          { at: 'Mon 16 Nov 10:10', service: 'payment-capture', version: '2.31.0', summary: 'Add currency to the capture audit log' },
          { at: 'Tue 17 Nov 09:20', service: 'order-service', version: '8.4.0', summary: 'New order confirmation e-mail template' },
          { at: 'Tue 17 Nov 15:38', service: 'payment-capture', version: '2.31.1', summary: 'Fix NullPointerException for orders without a billing address' },
          { at: 'Wed 18 Nov 11:02', service: 'payment-capture', version: '2.32.0', summary: 'Upgrade JSON library' },
        ],
      },
    },
    {
      category: 'logs',
      caption: 'Aggregated logs of two payment-capture pods between 11:03:04 and 11:03:57 today, filtered on event e7c1a9d2 plus lifecycle messages. The pod name is the first column.',
      exhibit: {
        id: 'capture-log',
        kind: 'code',
        language: 'plaintext',
        title: 'payment-capture logs, pods 5f7c9d-7xk2p (version 2.31.1) and 84b6f5-m4q8z (version 2.32.0)',
        code: code`
          5f7c9d-7xk2p 11:03:04.118 INFO  [capture-worker] c.t.capture.CaptureHandler : Capturing event=e7c1a9d2-5b1f-4c7e-9a50-3f2d8b6a4c11 order=ord-7719402 amount=84.90 EUR (order-confirmed-7@88412)
          5f7c9d-7xk2p 11:03:04.251 INFO  [capture-worker] c.t.capture.CaptureHandler : Captured event=e7c1a9d2-5b1f-4c7e-9a50-3f2d8b6a4c11 order=ord-7719402 capture=cap_9f3k2m7q
          5f7c9d-7xk2p 11:03:07.012 INFO  [SpringApplicationShutdownHook] o.s.b.w.e.tomcat.GracefulShutdown : Commencing graceful shutdown. Waiting for active requests to complete
          5f7c9d-7xk2p 11:03:07.019 INFO  [tomcat-shutdown] o.s.b.w.e.tomcat.GracefulShutdown : Graceful shutdown complete
          5f7c9d-7xk2p 11:03:07.166 INFO  [SpringApplicationShutdownHook] com.zaxxer.hikari.HikariDataSource : HikariPool-1 - Shutdown completed.
          5f7c9d-7xk2p (no further log lines from this pod; container exited with code 143 at 11:03:07)

          84b6f5-m4q8z 11:03:52.640 INFO  [kafka-coordinator-heartbeat-thread | payment-capture] o.a.k.c.c.internals.ConsumerCoordinator : [Consumer clientId=consumer-payment-capture-1, groupId=payment-capture] Request joining group due to: group is already rebalancing
          84b6f5-m4q8z 11:03:52.871 INFO  [capture-worker] o.a.k.c.c.i.ConsumerRebalanceListenerInvoker : [Consumer clientId=consumer-payment-capture-1, groupId=payment-capture] Revoke previously assigned partitions order-confirmed-18, order-confirmed-19, order-confirmed-20
          84b6f5-m4q8z 11:03:52.872 INFO  [capture-worker] o.a.k.c.c.internals.ConsumerCoordinator : [Consumer clientId=consumer-payment-capture-1, groupId=payment-capture] (Re-)joining group
          84b6f5-m4q8z 11:03:55.482 INFO  [capture-worker] o.a.k.c.c.internals.ConsumerCoordinator : [Consumer clientId=consumer-payment-capture-1, groupId=payment-capture] Successfully joined group with generation Generation{generationId=213, memberId='consumer-payment-capture-1-6c2f81d4-0a7e-4b39-9d55-e1f3a8b07c62', protocolName='range'}
          84b6f5-m4q8z 11:03:55.511 INFO  [capture-worker] o.a.k.c.c.internals.ConsumerCoordinator : [Consumer clientId=consumer-payment-capture-1, groupId=payment-capture] Successfully synced group in generation Generation{generationId=213, memberId='consumer-payment-capture-1-6c2f81d4-0a7e-4b39-9d55-e1f3a8b07c62', protocolName='range'}
          84b6f5-m4q8z 11:03:55.513 INFO  [capture-worker] o.a.k.c.c.i.ConsumerRebalanceListenerInvoker : [Consumer clientId=consumer-payment-capture-1, groupId=payment-capture] Adding newly assigned partitions: order-confirmed-4, order-confirmed-5, order-confirmed-6, order-confirmed-7
          84b6f5-m4q8z 11:03:55.527 INFO  [capture-worker] o.a.k.c.c.internals.ConsumerUtils : Setting offset for partition order-confirmed-7 to the committed offset FetchPosition{offset=88412, offsetEpoch=Optional[4], currentLeader=LeaderAndEpoch{leader=Optional[kafka-3.internal:9092 (id: 3 rack: null)], epoch=4}}
          84b6f5-m4q8z 11:03:55.902 INFO  [capture-worker] c.t.capture.CaptureHandler : Capturing event=e7c1a9d2-5b1f-4c7e-9a50-3f2d8b6a4c11 order=ord-7719402 amount=84.90 EUR (order-confirmed-7@88412)
          84b6f5-m4q8z 11:03:56.031 INFO  [capture-worker] c.t.capture.CaptureHandler : Captured event=e7c1a9d2-5b1f-4c7e-9a50-3f2d8b6a4c11 order=ord-7719402 capture=cap_2h8w4x1d
        `,
      },
    },
    {
      category: 'traces',
      caption: 'The distributed trace that contains order ord-7719402. Trace context travels in the Kafka record headers, so consumer spans join the trace of the request that produced the event.',
      exhibit: {
        id: 'trace-event',
        kind: 'trace',
        title: 'Trace 61d0…7ab, started 11:03:03.990 by POST /orders/ord-7719402/confirm',
        spans: [
          { id: 'root', service: 'order-service', op: 'POST /orders/{id}/confirm', startMs: 0, durMs: 91 },
          { id: 'tx', parent: 'root', service: 'postgresql (orders)', op: 'UPDATE orders SET status = CONFIRMED; COMMIT', startMs: 12, durMs: 58 },
          { id: 'send', parent: 'root', service: 'order-service', op: 'order-confirmed send (partition 7, offset 88412)', startMs: 76, durMs: 6 },
          { id: 'proc1', parent: 'send', service: 'payment-capture (pod 5f7c9d-7xk2p)', op: 'order-confirmed process', startMs: 128, durMs: 135 },
          { id: 'psp1', parent: 'proc1', service: 'psp-api', op: 'HTTP POST /v1/captures (201)', startMs: 131, durMs: 118 },
          { id: 'ins1', parent: 'proc1', service: 'postgresql (captures)', op: 'INSERT captures', startMs: 252, durMs: 5 },
          { id: 'proc2', parent: 'send', service: 'payment-capture (pod 84b6f5-m4q8z)', op: 'order-confirmed process', startMs: 51912, durMs: 131 },
          { id: 'psp2', parent: 'proc2', service: 'psp-api', op: 'HTTP POST /v1/captures (201)', startMs: 51915, durMs: 116 },
          { id: 'ins2', parent: 'proc2', service: 'postgresql (captures)', op: 'INSERT captures', startMs: 52034, durMs: 5 },
        ],
      },
    },
    {
      category: 'kafka-metrics',
      caption: 'Offset commits of group payment-capture for partition order-confirmed-7 around 11:03, decoded from the `__consumer_offsets` topic, with the pod that owned the partition at that time.',
      exhibit: {
        id: 'offset-commits',
        kind: 'table',
        title: 'Offset commits for order-confirmed-7, 11:02:40 to 11:04:15',
        columns: ['Commit timestamp', 'Committed offset', 'Partition owner'],
        rows: [
          ['11:02:42.310', 88402, '5f7c9d-7xk2p'],
          ['11:02:47.312', 88405, '5f7c9d-7xk2p'],
          ['11:02:52.315', 88407, '5f7c9d-7xk2p'],
          ['11:02:57.318', 88410, '5f7c9d-7xk2p'],
          ['11:03:02.321', 88412, '5f7c9d-7xk2p'],
          ['(no commits for 66 seconds)', '', ''],
          ['11:04:08.412', 88439, '84b6f5-m4q8z'],
          ['11:04:13.420', 88445, '84b6f5-m4q8z'],
        ],
        caption: 'Broker 2 (group coordinator) logged at 11:03:52: "Member consumer-payment-capture-1-b93e… in group payment-capture has failed, removing it from the group".',
      },
    },
    {
      category: 'kafka-metrics',
      caption: 'Total lag of group payment-capture during this morning\'s rollout, from the lag exporter.',
      exhibit: {
        id: 'lag-series',
        kind: 'series',
        title: 'Group payment-capture on order-confirmed: total lag',
        xLabel: 'minutes after 10:55',
        unit: 'records',
        series: [
          {
            name: 'total lag',
            points: [[0, 5], [5, 6], [7.5, 5], [8.1, 6], [9.1, 122], [9.4, 7], [9.8, 6], [10.8, 117], [11.1, 6], [11.45, 7], [12.45, 125], [12.75, 6], [13.1, 5], [14.1, 119], [14.4, 7], [14.8, 6], [15.8, 121], [16.1, 6], [16.45, 7], [17.45, 116], [17.75, 6], [20, 5], [25, 6]],
          },
        ],
        markers: [
          { x: 7, label: 'rollout of 2.32.0 starts' },
          { x: 16.5, label: 'last old pod terminated' },
        ],
      },
    },
    {
      category: 'code',
      caption: 'The consumer loop, the handler and the entity of payment-capture. None of them changed in the releases of this week.',
      exhibit: {
        id: 'handler-code',
        kind: 'code',
        language: 'java',
        title: 'CaptureWorker.java, CaptureHandler.java, Capture.java',
        code: code`
          @Component
          public class CaptureWorker implements Runnable {

              private final ExecutorService executor =
                      Executors.newSingleThreadExecutor(r -> new Thread(r, "capture-worker"));

              @PostConstruct
              void start() {
                  executor.submit(this);
              }

              @Override
              public void run() {
                  consumer.subscribe(List.of("order-confirmed"));
                  while (true) {
                      ConsumerRecords<String, OrderConfirmed> records = consumer.poll(Duration.ofMillis(500));
                      for (ConsumerRecord<String, OrderConfirmed> record : records) {
                          handler.handle(record.value(), record);
                      }
                  }
              }
          }

          @Component
          public class CaptureHandler {

              public void handle(OrderConfirmed event, ConsumerRecord<?, ?> record) {
                  log.info("Capturing event={} order={} amount={} {} ({}-{}@{})", event.eventId(), event.orderId(),
                          event.amount(), event.currency(), record.topic(), record.partition(), record.offset());

                  // POST /v1/captures {"authorization": "...", "amount": ..., "currency": "..."}
                  CaptureResult result = psp.capture(event.authorizationId(), event.amount(), event.currency());

                  captures.save(new Capture(UUID.randomUUID(), event.orderId(), event.eventId(),
                          result.captureId(), event.amount(), event.currency()));
                  log.info("Captured event={} order={} capture={}", event.eventId(), event.orderId(), result.captureId());
              }
          }

          @Entity
          @Table(name = "captures")
          public class Capture {
              @Id
              private UUID id;
              private String orderId;
              private UUID eventId;
              private String providerCaptureId;
              private BigDecimal amount;
              private String currency;
              @CreationTimestamp
              private Instant createdAt;
          }
        `,
      },
    },
    {
      category: 'config',
      caption: 'Kafka client configuration of both services as logged at startup (selected lines), the provider client settings and the Kubernetes Deployment of payment-capture.',
      exhibit: {
        id: 'app-config',
        kind: 'code',
        language: 'plaintext',
        title: 'Configuration: payment-capture and order-service',
        code: code`
          # payment-capture: o.a.k.clients.consumer.ConsumerConfig : ConsumerConfig values:
              auto.commit.interval.ms = 5000
              auto.offset.reset = earliest
              enable.auto.commit = true
              group.id = payment-capture
              group.instance.id = null
              heartbeat.interval.ms = 3000
              isolation.level = read_uncommitted
              max.poll.interval.ms = 300000
              max.poll.records = 500
              partition.assignment.strategy = [class org.apache.kafka.clients.consumer.RangeAssignor, class org.apache.kafka.clients.consumer.CooperativeStickyAssignor]
              session.timeout.ms = 45000

          # payment-capture: application.yml
          psp:
            base-url: https://api.psp.example
            connect-timeout: 2s
            read-timeout: 5s
            retry:
              max-attempts: 1

          # payment-capture: deployment.yaml
          spec:
            replicas: 6
            strategy:
              type: RollingUpdate
              rollingUpdate:
                maxSurge: 1
                maxUnavailable: 0
            template:
              spec:
                terminationGracePeriodSeconds: 30

          # order-service: o.a.k.clients.producer.ProducerConfig : ProducerConfig values:
              acks = -1
              delivery.timeout.ms = 120000
              enable.idempotence = true
              max.in.flight.requests.per.connection = 5
              retries = 2147483647
              transactional.id = null
        `,
      },
    },
    {
      category: 'kafka-metrics',
      caption: 'Records of partition 7 of the topic around the offset in question, read with the console consumer, and a count of records in the whole topic that contain the event id.',
      exhibit: {
        id: 'topic-dump',
        kind: 'code',
        language: 'plaintext',
        title: 'kafka-console-consumer.sh on order-confirmed',
        code: code`
          $ kafka-console-consumer.sh --bootstrap-server kafka-1.internal:9092 --topic order-confirmed \
              --partition 7 --offset 88410 --max-messages 5 \
              --property print.timestamp=true --property print.offset=true --property print.key=true
          CreateTime:1794999779981	Offset:88410	ord-7719377	{"eventId":"0b6d2f71-93ac-4e0b-8a47-c5d1e9f03b28","orderId":"ord-7719377","amount":"19.99","currency":"EUR",...}
          CreateTime:1794999781870	Offset:88411	ord-7719385	{"eventId":"d18c5a03-6e4f-49b2-b7d0-2a9f81c64e57","orderId":"ord-7719385","amount":"249.00","currency":"EUR",...}
          CreateTime:1794999784070	Offset:88412	ord-7719402	{"eventId":"e7c1a9d2-5b1f-4c7e-9a50-3f2d8b6a4c11","orderId":"ord-7719402","amount":"84.90","currency":"EUR",...}
          CreateTime:1794999786355	Offset:88413	ord-7719409	{"eventId":"4a90d3be-7f26-4d18-b5c1-9e02a7f6d355","orderId":"ord-7719409","amount":"129.00","currency":"EUR",...}
          CreateTime:1794999788412	Offset:88414	ord-7719416	{"eventId":"7f52e0c9-1b8d-4a63-9e14-d06b3c7a2f90","orderId":"ord-7719416","amount":"42.50","currency":"EUR",...}
          Processed a total of 5 messages

          $ kafka-console-consumer.sh --bootstrap-server kafka-1.internal:9092 --topic order-confirmed \
              --from-beginning --timeout-ms 20000 2>/dev/null | grep -c e7c1a9d2-5b1f-4c7e-9a50-3f2d8b6a4c11
          1
        `,
      },
    },
  ],

  initialEvidence: ['duplicate-report', 'capture-rows'],
  budgetMinutes: 30,

  steps: [
    {
      id: 'deploys',
      label: 'Compare the times of the duplicates with the deployment history',
      costMinutes: 2,
      reveals: ['deploy-history'],
      value: 'key',
      rationale: 'The duplicates are confined to six 10-minute windows in three days. Each pair of windows coincides with a rollout of `payment-capture`, and the only `order-service` deployment has no duplicates near it. That tells you where to look and what kind of event to look for: something that happens when consumer pods are replaced.',
    },
    {
      id: 'follow-event',
      label: 'Pick one double-charged order and follow its event id through the payment-capture logs',
      costMinutes: 5,
      reveals: ['capture-log'],
      value: 'key',
      rationale: 'One concrete event shows the whole mechanism: the same partition and offset handled by two pods 52 seconds apart, the first pod exiting without any Kafka consumer shutdown messages, and the second pod starting at "the committed offset 88412", which is the record the first pod had already processed.',
    },
    {
      id: 'offsets',
      label: 'Decode the group\'s offset commits for that partition and look at lag during the rollout',
      costMinutes: 5,
      reveals: ['offset-commits', 'lag-series'],
      value: 'key',
      rationale: 'Quantifies the window. Commits arrive every five seconds; the last one before the pod died was 88412 at 11:03:02, and the pod handled 88412 and 88413 after it. The lag graph shows the same pattern for each of the six pods replaced.',
    },
    {
      id: 'read-code',
      label: 'Read the consumer loop, the handler and the configuration',
      costMinutes: 6,
      reveals: ['handler-code', 'app-config'],
      value: 'key',
      rationale: 'Shows why a redelivered record becomes a second charge: the handler calls the provider unconditionally, sends nothing that identifies the event, and stores the row under a random id with no uniqueness on `event_id`. It also shows the loop has no shutdown path and relies on periodic auto-commit.',
    },
    {
      id: 'trace',
      label: 'Open the distributed trace of the affected order',
      costMinutes: 3,
      reveals: ['trace-event'],
      value: 'supporting',
      rationale: 'A compact confirmation: one send span with two process spans under it, on different pods, each with its own successful call to the provider. If you already followed the event through the logs it adds little.',
    },
    {
      id: 'inspect-topic',
      label: 'Read the topic around the affected offset to see whether the event was published twice',
      costMinutes: 4,
      reveals: ['topic-dump'],
      value: 'supporting',
      rationale: 'Directly tests the most popular alternative theory. The event id occurs once in the topic, so nothing upstream of the consumer duplicated it. The identical partition and offset in both pods\' logs already implied this.',
    },
    {
      id: 'producer-audit',
      label: 'Audit the order-service producer: retries, idempotence, transaction settings',
      costMinutes: 6,
      reveals: [],
      value: 'low',
      rationale: 'It follows the team lead\'s suggestion rather than the evidence. The duplicates cluster around deployments of the consumer, not the producer, and one look at the topic answers the question faster than a review of producer settings.',
    },
    {
      id: 'psp-ticket',
      label: 'Open a priority ticket with the payment provider asking whether they processed requests twice',
      costMinutes: 8,
      reveals: [],
      value: 'misleading',
      rationale: 'The captures table already holds two different provider capture ids per affected order, created almost a minute apart, so the provider received two requests. Waiting for an external answer spends a quarter of the budget on a question your own data has answered.',
    },
    {
      id: 'reproduce',
      label: 'Reproduce in staging: delete a payment-capture pod under load and count captures per event',
      costMinutes: 10,
      reveals: [],
      value: 'supporting',
      rationale: 'A good way to prove the mechanism and later to verify the fix, and it does reproduce. During the investigation it is expensive compared with reading production logs that already contain a worked example.',
    },
  ],

  hypotheses: [
    {
      id: 'non-idempotent-consumer',
      statement:
        'The consumer is at-least-once and its capture call is not idempotent: records that were processed but whose offsets were not yet committed when a pod stopped are redelivered to another pod, which charges again because nothing deduplicates on the event id.',
      verdict: 'root',
      why: 'Record `order-confirmed-7@88412` was captured by pod 7xk2p at 11:03:04, after the last commit (88412 at 11:03:02). When the partition moved, pod m4q8z started from committed offset 88412 and captured the same record at 11:03:55. The handler sends no idempotency key and the table accepts two rows with the same `event_id`. Redelivery after a consumer stops is normal Kafka behaviour; turning it into a second charge is the defect.',
    },
    {
      id: 'ungraceful-shutdown',
      statement: 'payment-capture pods stop without committing offsets or leaving the group, so every rollout leaves up to five seconds of processed records uncommitted per pod.',
      verdict: 'contributing',
      why: 'True, and it is why the duplicates appear at deployments: the loop has no shutdown path, the pod logs no consumer close, and the coordinator removes the member only after the 45 s session timeout. A clean shutdown would shrink the window to almost nothing during rollouts. It cannot close it: a crash, an out-of-memory kill or a node failure leaves the same uncommitted records, so the handler must tolerate redelivery either way.',
    },
    {
      id: 'producer-duplicates',
      statement: 'order-service published the OrderConfirmed event twice (for example through producer retries), so the consumer correctly processed two records.',
      verdict: 'wrong',
      why: 'Both pods logged the same partition and offset, 7@88412; two published records would have two offsets. The event id occurs exactly once in the topic, and the producer already runs with `enable.idempotence = true` and `acks = -1`.',
    },
    {
      id: 'provider-double',
      statement: 'The payment provider processed a single capture request twice.',
      verdict: 'wrong',
      why: 'The trace shows two separate HTTP requests from two pods 52 seconds apart, each answered with 201 and its own capture id (`cap_9f3k2m7q`, `cap_2h8w4x1d`). The provider did what it was asked, twice.',
    },
    {
      id: 'http-retry',
      statement: 'The HTTP client in payment-capture retried a capture request after a timeout.',
      verdict: 'wrong',
      why: 'Retries are disabled (`max-attempts: 1`) and both calls completed in under 120 ms. A client retry would come from the same pod within seconds and would not be limited to deployment windows.',
    },
    {
      id: 'concurrent-owners',
      statement: 'Two consumers of the group owned partition 7 at the same time and both received the record.',
      verdict: 'wrong',
      why: 'The first pod\'s process had exited at 11:03:07. The second pod was assigned the partition in generation 213 at 11:03:55, after the coordinator removed the dead member. Ownership was sequential; the overlap is in processed-but-uncommitted offsets, not in time.',
    },
  ],

  mitigations: [
    {
      id: 'refund-duplicates',
      text: 'Run the duplicate-capture query, refund the second capture of each of the 69 affected orders and brief customer support',
      effect: 'resolves',
      why: 'The harm that exists right now is 69 customers who paid twice. The query identifies every one of them precisely, and proactive refunds end the customer impact. Keep the query running after every restart until the fix is live.',
    },
    {
      id: 'freeze-deploys',
      text: 'Freeze deployments and manual restarts of payment-capture until the fix is ready, and make the fix the next rollout',
      effect: 'reduces',
      why: 'Removes the known trigger, so no new batch of duplicates is expected. A pod can still crash or be evicted, which would duplicate a few captures, so the reconciliation query must stay in place.',
    },
    {
      id: 'rollback',
      text: 'Roll payment-capture back to the version that ran before Monday',
      effect: 'harmful',
      why: 'The handler and the loop did not change this week; older versions behave identically. The rollback is itself a rolling replacement of six pods and can be expected to produce another 20 or so double charges.',
    },
    {
      id: 'producer-eos',
      text: 'Enable transactions ("exactly-once") on the order-service producer',
      effect: 'neutral',
      why: 'The event is already written exactly once. Producer idempotence and transactions protect writes to Kafka; they say nothing about how often a consumer performs an HTTP call for a record it reads.',
    },
    {
      id: 'scale-to-zero',
      text: 'Scale payment-capture to zero until the fix is deployed',
      effect: 'harmful',
      why: 'Stopping the pods is the very event that leaves processed records uncommitted, so the scale-down creates duplicates when the service returns. Meanwhile no order is captured at all, and authorisations start to expire.',
    },
    {
      id: 'slower-rollout',
      text: 'Replace the pods by hand, one every ten minutes, instead of a normal rollout',
      effect: 'neutral',
      why: 'Each pod is still stopped abruptly with up to five seconds of uncommitted work. The spacing between pods does not change how many records each one leaves behind.',
    },
  ],

  fixes: [
    {
      id: 'idempotent-capture',
      text: 'Make the capture idempotent end to end: send the event id as the provider\'s idempotency key, and enforce a unique constraint on `captures.event_id` so a redelivered event is detected and skipped',
      quality: 'root',
      why: 'With an idempotency key the provider returns the original capture for a repeated request, which also covers the case where a pod dies between the HTTP call and the insert. The unique constraint makes the local record of "already done" authoritative and stops a second row. Redelivery then becomes harmless, whatever causes it.',
    },
    {
      id: 'graceful-shutdown',
      text: 'Shut the consumer down cleanly on SIGTERM: `wakeup()`, finish the current record, `commitSync()`, `close()`',
      quality: 'defense',
      why: 'Removes the uncommitted window during planned restarts and lets the group rebalance immediately through a LeaveGroup instead of stalling four partitions for 45 seconds. It does nothing for crashes, which is why it is a defence and not the fix.',
    },
    {
      id: 'commit-after-batch',
      text: 'Disable auto-commit and commit synchronously after each processed batch and in `onPartitionsRevoked`',
      quality: 'defense',
      why: 'Ties the committed position to completed work instead of to a timer, which narrows the redelivery window from five seconds of records to the batch in flight. The window between the side effect and the commit can be made small, never zero.',
    },
    {
      id: 'continuous-reconciliation',
      text: 'Turn the duplicate-capture query into a continuous check that alerts within minutes, and review it after every rollout',
      quality: 'defense',
      why: 'The first duplicates occurred on Monday morning and were understood on Wednesday afternoon through customer complaints. An alert on "more than one capture per event id" would have fired within minutes of the first rollout.',
    },
    {
      id: 'exactly-once-settings',
      text: 'Configure Kafka exactly-once: a transactional producer in order-service and `isolation.level=read_committed` in payment-capture',
      quality: 'cosmetic',
      why: 'Kafka transactions make a consume-transform-produce cycle atomic when both the output and the offsets live in Kafka. A call to an external payment API is outside that transaction, so the consumer would still repeat it after a redelivery.',
    },
    {
      id: 'commit-first',
      text: 'Commit the offset before calling the payment provider so that a record can never be processed twice',
      quality: 'harmful',
      why: 'This is at-most-once: a pod that dies after the commit and before the capture loses the charge silently, and nothing will retry it. Double charges are visible and refundable; missing captures are revenue lost without any signal.',
    },
  ],

  notesRubric: [
    { id: 'mechanism', text: 'Explains the mechanism: processed but uncommitted records are redelivered after the partition moves, and the handler repeats a non-idempotent side effect', weight: 3, level: 'must' },
    { id: 'evidence', text: 'Cites the same partition and offset on two pods and the last committed offset (88412) relative to the processing times', weight: 2, level: 'must' },
    { id: 'trigger-vs-cause', text: 'Separates the trigger (abrupt pod stop at rollouts, 5 s auto-commit) from the cause (no idempotency or deduplication)', weight: 2, level: 'senior' },
    { id: 'producer-ruled-out', text: 'Rules out the producer and the provider with specific evidence, and explains what producer idempotence does and does not cover', weight: 2, level: 'senior' },
    { id: 'customers-first', text: 'Addresses the affected customers (identify, refund, inform) before or alongside the technical fix', weight: 1, level: 'senior' },
    { id: 'idempotency-design', text: 'Describes where the idempotency key must be enforced (provider and own database) and the gap each one alone leaves', weight: 1, level: 'staff' },
  ],

  debrief: {
    narrative:
      '`payment-capture` reads a record, calls the payment provider, inserts a row, and relies on the Kafka client to commit offsets every five seconds from inside `poll()`. That is at-least-once delivery: at any moment there are records whose side effect has happened and whose offset has not been committed.\n\nNormally nobody notices, because the next automatic commit covers them. During a rollout Kubernetes sends SIGTERM to an old pod. The worker thread runs an endless loop with no shutdown path, so the Spring context closes, the JVM exits within 200 ms, and the consumer is never closed: no final commit, no LeaveGroup. On partition 7 the last commit was offset 88412 at 11:03:02; the pod then captured the payments of offsets 88412 and 88413 and was gone at 11:03:07.\n\nThe coordinator noticed the missing heartbeats 45 seconds later and rebalanced. The new owner of partition 7 was positioned at the committed offset, 88412, and did what the code says: it called the provider for each record. The provider received a perfectly valid second request with nothing to connect it to the first and charged the card again. Four partitions at half a record per second each, with on average half of a five-second commit interval outstanding, gives about five duplicates per pod and roughly 20 to 30 per rollout, which matches the 23, 19 and 27 observed.\n\nThe topic contains each event once. No setting on the producer could have changed the outcome, because the duplication happens between reading a record and committing its offset, on the consumer.',
    idealPath: ['deploys', 'follow-event', 'offsets', 'read-code'],
    prevention:
      '- Assume every consumer will see some records more than once and design the side effect for it: a stable business key (the event id) passed as an idempotency key to external systems and enforced with a unique constraint locally.\n- Know what "exactly-once" in Kafka covers: writes to Kafka and offsets committed in the same Kafka transaction. Anything else needs idempotency or an outbox.\n- Close consumers on shutdown and commit after completed work, to keep the redelivery window small and rebalances fast.\n- Test redelivery deliberately: kill a consumer mid-batch in an integration test and assert one side effect per event.\n- Reconcile money continuously, not only at settlement time.',
    interviewAngle:
      'Interviewers use this scenario to check whether "exactly-once" is a slogan or an understood mechanism for you. Strong answers locate the duplication precisely (between the side effect and the offset commit), explain why producer idempotence and Kafka transactions do not reach an external HTTP call, and propose idempotency at the point of the side effect, including the crash between the provider call and the local insert. They also handle the incident like an owner: find and refund the affected customers first, stop the trigger, and avoid "fixes" such as committing first, which trade a visible problem for an invisible one.',
  },

  references: [
    { title: 'Apache Kafka documentation: Message Delivery Semantics', url: 'https://kafka.apache.org/documentation/#semantics', kind: 'official' },
    { title: 'KafkaConsumer Javadoc: offsets and consumer position, manual offset control', url: 'https://kafka.apache.org/37/javadoc/org/apache/kafka/clients/consumer/KafkaConsumer.html', kind: 'official' },
    { title: 'IETF HTTP API working group draft: The Idempotency-Key HTTP Header Field', url: 'https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/', kind: 'spec' },
    { title: 'Martin Kleppmann, Designing Data-Intensive Applications', kind: 'book', locator: 'Chapter 11, "Stream Processing": fault tolerance, idempotence, exactly-once (effectively-once) processing' },
  ],
  review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
})
