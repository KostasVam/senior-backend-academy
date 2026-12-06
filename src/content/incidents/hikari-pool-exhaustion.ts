import { code, defineIncident } from '@/content/define'

export default defineIncident({
  id: 'incident-hikari-pool-exhaustion',
  title: 'Checkout requests time out while the database looks idle',
  module: 'spring-hibernate',
  subtopic: 'web-cloud',
  difficulty: 'advanced',
  tags: ['hikaricp', 'connection-pool', 'transaction-scope', 'external-call', 'timeouts'],

  alert:
    '**PagerDuty, 14:21 UTC:** `order-service` error rate above 20% for 5 minutes. p99 latency of `POST /orders` is 30.4 s (normal: 180 ms). Customers report that checkout hangs and then fails.',

  context: {
    summary:
      '`order-service` is a Spring Boot 3 application on Java 21, running 6 pods behind a gateway. It stores orders in PostgreSQL through Spring Data JPA with a HikariCP pool, and calls `partner-pricing`, an external HTTP API operated by another company, to confirm promotional prices. Order events are published to Kafka through a transactional outbox.',
    graph: {
      nodes: [
        { id: 'client', kind: 'client', label: 'Web and mobile clients', pos: [0, 140] },
        { id: 'gw', kind: 'api-gateway', label: 'API gateway', pos: [200, 140] },
        { id: 'orders', kind: 'service', label: 'order-service (6 pods)', instances: 6, pos: [420, 140] },
        { id: 'pg', kind: 'sql-db', label: 'PostgreSQL (orders)', pos: [680, 40] },
        { id: 'pricing', kind: 'external', label: 'partner-pricing (external API)', pos: [680, 140] },
        { id: 'kafka', kind: 'kafka', label: 'Kafka (order events)', pos: [680, 250] },
        { id: 'mon', kind: 'monitoring', label: 'Prometheus, tracing', pos: [420, 290] },
      ],
      edges: [
        { id: 'e1', from: 'client', to: 'gw', kind: 'sync' },
        { id: 'e2', from: 'gw', to: 'orders', kind: 'sync' },
        { id: 'e3', from: 'orders', to: 'pg', kind: 'sync', label: 'JPA / HikariCP' },
        { id: 'e4', from: 'orders', to: 'pricing', kind: 'sync', label: 'HTTPS' },
        { id: 'e5', from: 'orders', to: 'kafka', kind: 'async-publish', label: 'outbox relay' },
        { id: 'e6', from: 'mon', to: 'orders', kind: 'observes' },
      ],
    },
  },

  timeline: [
    { at: '11:05', text: 'order-service 4.18.0 deployed (rolling). No alerts.' },
    { at: '14:12', text: 'partner-pricing status page reports "elevated response times".' },
    { at: '14:16', text: 'First `SQLTransientConnectionException` in order-service logs.' },
    { at: '14:21', text: 'Error-rate alert fires. On-call engineer paged.' },
    { at: '14:23', text: 'Kubernetes restarts two order-service pods after liveness probe failures. Error rate unchanged.' },
  ],

  evidence: [
    {
      category: 'logs',
      caption: 'order-service application log, one pod, around the start of the incident.',
      exhibit: {
        id: 'app-log',
        kind: 'code',
        language: 'plaintext',
        title: 'order-service log',
        code: code`
          14:16:02.118 WARN  [http-nio-8080-exec-41] o.h.e.jdbc.spi.SqlExceptionHelper : SQL Error: 0, SQLState: null
          14:16:02.118 ERROR [http-nio-8080-exec-41] o.h.e.jdbc.spi.SqlExceptionHelper : HikariPool-1 - Connection is not available, request timed out after 30000ms (total=20, active=20, idle=0, waiting=143)
          14:16:02.121 ERROR [http-nio-8080-exec-41] c.a.orders.api.OrderController : POST /orders failed
            org.springframework.transaction.CannotCreateTransactionException: Could not open JPA EntityManager for transaction
            Caused by: java.sql.SQLTransientConnectionException: HikariPool-1 - Connection is not available, request timed out after 30000ms
          14:16:02.640 ERROR [http-nio-8080-exec-77] c.a.orders.api.OrderController : GET /orders/8841207 failed
            Caused by: java.sql.SQLTransientConnectionException: HikariPool-1 - Connection is not available, request timed out after 30000ms
          14:16:03.007 WARN  [http-nio-8080-exec-12] c.a.orders.pricing.PricingClient : partner-pricing responded in 41873 ms
          14:16:03.912 ERROR [http-nio-8080-exec-90] c.a.orders.api.OrderController : POST /orders failed
            Caused by: java.sql.SQLTransientConnectionException: HikariPool-1 - Connection is not available, request timed out after 30000ms
        `,
      },
    },
    {
      category: 'resources',
      caption: 'CPU and heap of order-service pods, averaged, 14:00 to 14:30.',
      exhibit: {
        id: 'pod-resources',
        kind: 'series',
        title: 'order-service pod resources',
        xLabel: 'minutes after 14:00',
        unit: '% of limit',
        series: [
          { name: 'CPU', points: [[0, 38], [5, 37], [10, 39], [12, 31], [15, 14], [20, 9], [25, 8], [30, 9]] },
          { name: 'Heap used', points: [[0, 52], [5, 55], [10, 51], [12, 54], [15, 58], [20, 57], [25, 53], [30, 56]] },
        ],
        markers: [{ x: 21, label: 'alert' }],
      },
    },
    {
      category: 'db-metrics',
      caption: 'HikariCP pool gauges for one pod, 14:00 to 14:30.',
      exhibit: {
        id: 'hikari-metrics',
        kind: 'series',
        title: 'hikaricp_connections (pod order-service-7c9f-2xk4q)',
        xLabel: 'minutes after 14:00',
        unit: 'connections / threads',
        series: [
          { name: 'active', points: [[0, 4], [5, 5], [10, 4], [12, 9], [14, 17], [16, 20], [20, 20], [25, 20], [30, 20]] },
          { name: 'pending (threads waiting)', points: [[0, 0], [5, 0], [10, 0], [12, 0], [14, 2], [16, 143], [20, 171], [25, 168], [30, 174]] },
        ],
        markers: [{ x: 12, label: 'partner slow' }],
      },
    },
    {
      category: 'db-metrics',
      caption: 'PostgreSQL server view at 14:24.',
      exhibit: {
        id: 'pg-activity',
        kind: 'table',
        title: 'PostgreSQL: pg_stat_activity summary and host metrics',
        columns: ['Metric', 'Value', 'Normal range'],
        rows: [
          ['CPU utilisation', '6%', '25 to 40%'],
          ['Connections from order-service', '120 of 120', '20 to 40'],
          ['  state = active', 2, '5 to 15'],
          ['  state = idle in transaction', 116, '0 to 2'],
          ['  state = idle', 2, '10 to 30'],
          ['Longest "idle in transaction" age', '47 s', '< 0.2 s'],
          ['Lock waits', 0, '0'],
          ['Query p99 (pg_stat_statements)', '3.1 ms', '2 to 5 ms'],
        ],
      },
    },
    {
      category: 'traces',
      caption: 'Trace of one failed-slow `POST /orders` request that did obtain a connection.',
      exhibit: {
        id: 'trace-order',
        kind: 'trace',
        title: 'Trace 7f3a…c21, POST /orders, 42.3 s',
        spans: [
          { id: 'root', service: 'order-service', op: 'POST /orders', startMs: 0, durMs: 42310 },
          { id: 'tx', parent: 'root', service: 'order-service', op: 'OrderService.placeOrder (transaction)', startMs: 4, durMs: 42290 },
          { id: 'conn', parent: 'tx', service: 'order-service', op: 'HikariPool.getConnection', startMs: 5, durMs: 310 },
          { id: 'q1', parent: 'tx', service: 'postgresql', op: 'SELECT customer', startMs: 318, durMs: 3 },
          { id: 'q2', parent: 'tx', service: 'postgresql', op: 'INSERT order', startMs: 324, durMs: 4 },
          { id: 'http', parent: 'tx', service: 'partner-pricing', op: 'GET /v2/prices/confirm', startMs: 331, durMs: 41873 },
          { id: 'q3', parent: 'tx', service: 'postgresql', op: 'UPDATE order SET confirmed_price', startMs: 42207, durMs: 3 },
          { id: 'q4', parent: 'tx', service: 'postgresql', op: 'INSERT outbox_event', startMs: 42212, durMs: 2 },
          { id: 'commit', parent: 'tx', service: 'postgresql', op: 'COMMIT', startMs: 42216, durMs: 5 },
        ],
      },
    },
    {
      category: 'config',
      caption: 'Relevant application configuration of order-service 4.18.0.',
      exhibit: {
        id: 'app-config',
        kind: 'code',
        language: 'yaml',
        title: 'application.yml (excerpt)',
        code: code`
          spring:
            datasource:
              hikari:
                maximum-pool-size: 20
                connection-timeout: 30000
                leak-detection-threshold: 0
            jpa:
              open-in-view: false

          server:
            tomcat:
              threads:
                max: 200

          pricing:
            base-url: https://api.partner-pricing.example
            connect-timeout: 2s
            read-timeout: 60s
        `,
      },
    },
    {
      category: 'code',
      caption: 'The order placement method as changed in 4.18.0.',
      exhibit: {
        id: 'order-code',
        kind: 'code',
        language: 'java',
        title: 'OrderService.java (4.18.0)',
        code: code`
          @Transactional
          public OrderConfirmation placeOrder(PlaceOrderCommand cmd) {
              Customer customer = customers.getReferenceById(cmd.customerId());
              Order order = orders.save(Order.draft(customer, cmd.lines()));

              // 4.18.0: confirm promotional price with the partner before committing
              ConfirmedPrice price = pricingClient.confirm(order.id(), cmd.promoCode());
              order.confirmPrice(price);

              outbox.save(OutboxEvent.orderPlaced(order));
              return OrderConfirmation.of(order);
          }
        `,
      },
    },
    {
      category: 'deploys',
      caption: 'Deployments in the last 48 hours.',
      exhibit: {
        id: 'deploy-history',
        kind: 'deploys',
        title: 'Deployment history',
        entries: [
          { at: 'Yesterday 16:40', service: 'api-gateway', version: '2.9.3', summary: 'Dependency updates' },
          { at: 'Today 09:30', service: 'postgresql', version: 'n/a', summary: 'No changes; last maintenance 12 days ago' },
          { at: 'Today 11:05', service: 'order-service', version: '4.18.0', summary: 'Promotional prices: confirm price with partner-pricing during checkout' },
        ],
      },
    },
    {
      category: 'kafka-metrics',
      caption: 'Kafka metrics for the order-events topic, 14:00 to 14:30.',
      exhibit: {
        id: 'kafka-metrics',
        kind: 'table',
        title: 'Kafka: order-events',
        columns: ['Metric', '14:00', '14:15', '14:30'],
        rows: [
          ['Produce rate (records/s)', 212, 64, 9],
          ['Consumer group lag (fulfilment)', 0, 0, 0],
          ['Under-replicated partitions', 0, 0, 0],
          ['Broker request p99 (ms)', 4, 4, 3],
        ],
      },
    },
    {
      category: 'logs',
      caption: 'Thread dump summary of one pod at 14:24.',
      exhibit: {
        id: 'thread-dump',
        kind: 'code',
        language: 'plaintext',
        title: 'Thread dump summary (jcmd Thread.print, grouped by top frames)',
        code: code`
          200 threads "http-nio-8080-exec-*"

           20 threads  RUNNABLE (socket read)
               at java.net.Socket$SocketInputStream.read
               at c.a.orders.pricing.PricingClient.confirm(PricingClient.java:48)
               at c.a.orders.OrderService.placeOrder(OrderService.java:61)
               at ...TransactionInterceptor.invoke

          174 threads  TIMED_WAITING (parking)
               at com.zaxxer.hikari.util.ConcurrentBag.borrow
               at com.zaxxer.hikari.pool.HikariPool.getConnection
               at ...JpaTransactionManager.doBegin

            6 threads  WAITING (idle in Tomcat pool)
        `,
      },
    },
  ],

  initialEvidence: ['app-log', 'pod-resources'],
  budgetMinutes: 30,

  steps: [
    {
      id: 'check-pool',
      label: 'Look at the HikariCP pool metrics for the service',
      costMinutes: 3,
      reveals: ['hikari-metrics'],
      value: 'key',
      rationale: 'The log line says the pool is exhausted. The gauges show when it started and that it is saturated, not leaking slowly: active jumped to the maximum within minutes.',
    },
    {
      id: 'check-db',
      label: 'Check PostgreSQL: load, sessions by state, locks, slow queries',
      costMinutes: 5,
      reveals: ['pg-activity'],
      value: 'key',
      rationale: 'This separates "the database is slow" from "the application is holding connections". An idle database with nearly all sessions idle in transaction points at the application doing something else while a transaction is open.',
    },
    {
      id: 'trace',
      label: 'Open a distributed trace of a slow POST /orders request',
      costMinutes: 4,
      reveals: ['trace-order'],
      value: 'key',
      rationale: 'The trace shows directly what happens between obtaining the connection and committing: a 42-second HTTP call inside the transaction span.',
    },
    {
      id: 'thread-dump',
      label: 'Take a thread dump of one pod',
      costMinutes: 5,
      reveals: ['thread-dump'],
      value: 'supporting',
      rationale: 'Confirms the picture from a different angle: exactly pool-size threads are blocked in a socket read inside a transaction, and everyone else waits for a connection. Valuable when tracing is not available.',
    },
    {
      id: 'deploys',
      label: 'Review recent deployments and their change descriptions',
      costMinutes: 2,
      reveals: ['deploy-history'],
      value: 'supporting',
      rationale: 'Cheap and usually worth doing first. It surfaces the change that introduced the partner call into checkout, though the deployment was three hours before the incident, so it does not explain the timing alone.',
    },
    {
      id: 'read-code',
      label: 'Read the order placement code and the service configuration',
      costMinutes: 6,
      reveals: ['order-code', 'app-config'],
      value: 'supporting',
      rationale: 'Shows the mechanism in full: an HTTP call with a 60-second read timeout inside `@Transactional`, with a pool of 20 and 200 request threads.',
    },
    {
      id: 'kafka',
      label: 'Inspect Kafka broker and consumer lag metrics',
      costMinutes: 4,
      reveals: ['kafka-metrics'],
      value: 'low',
      rationale: 'Kafka is healthy. The falling produce rate is a consequence of orders not being placed, not a cause. Nothing in the alert or the logs pointed here.',
    },
    {
      id: 'restart',
      label: 'Restart all order-service pods and watch whether it recovers',
      costMinutes: 6,
      reveals: [],
      value: 'misleading',
      rationale: 'Kubernetes already restarted two pods without effect. A restart frees the connections for a few seconds, after which the same requests fill the pool again. It costs time and discards the thread state you would want to inspect.',
    },
    {
      id: 'increase-db',
      label: 'Ask the DBA team to investigate database performance',
      costMinutes: 8,
      reveals: [],
      value: 'misleading',
      rationale: 'The error mentions SQL and connections, so the database is the reflexive suspect. Nothing shows it being slow, and involving another team before checking your own pool metrics costs the most time of any option here.',
    },
  ],

  hypotheses: [
    {
      id: 'tx-external-call',
      statement:
        'A slow external HTTP call is made inside the database transaction, so each in-flight request holds a pooled connection for the duration of the call and the pool is exhausted.',
      verdict: 'root',
      why: 'The trace shows the partner call inside the transaction span. PostgreSQL shows 116 sessions idle in transaction while it is nearly idle itself. Exactly 20 threads per pod are blocked in the pricing client. When the partner slowed from milliseconds to 40 seconds, 20 concurrent checkouts were enough to pin every connection.',
    },
    {
      id: 'partner-slow',
      statement: 'partner-pricing became slow.',
      verdict: 'contributing',
      why: 'This is the trigger, and it is true. It is not the root cause: a slow dependency should slow or fail the requests that need it, not take down every endpoint that uses the database, including `GET /orders`.',
    },
    {
      id: 'pool-too-small',
      statement: 'The HikariCP pool of 20 connections is too small for 200 request threads.',
      verdict: 'wrong',
      why: 'The pool handled normal load with 4 to 5 active connections. With connections held for 40 seconds each, any realistic pool size is exhausted; a larger one only delays it and risks exhausting PostgreSQL\'s own connection limit.',
    },
    {
      id: 'db-slow',
      statement: 'PostgreSQL is overloaded or blocked by locks, so queries take too long and connections pile up.',
      verdict: 'wrong',
      why: 'Database CPU is at 6%, there are no lock waits, and query p99 is 3 ms. Only 2 sessions are active.',
    },
    {
      id: 'connection-leak',
      statement: 'Version 4.18.0 leaks connections: some code path never returns them to the pool.',
      verdict: 'wrong',
      why: 'A leak grows gradually from the time of the deployment at 11:05. Here the pool was healthy for three hours and saturated within four minutes of the partner slowing down. The trace also shows connections being returned after commit.',
    },
    {
      id: 'kafka-backpressure',
      statement: 'Publishing order events to Kafka is blocking request threads.',
      verdict: 'wrong',
      why: 'Events are written to an outbox table in the same transaction, not sent to Kafka on the request path. Kafka metrics are normal.',
    },
  ],

  mitigations: [
    {
      id: 'disable-feature',
      text: 'Turn off promotional price confirmation (feature flag) or roll back to 4.17.x',
      effect: 'resolves',
      why: 'Removes the external call from the transaction. Connections are held for milliseconds again and all endpoints recover. Promotions are unavailable meanwhile, which is a business trade-off to announce.',
    },
    {
      id: 'short-timeout',
      text: 'Lower the pricing client read timeout to about 1 second by configuration and restart',
      effect: 'reduces',
      why: 'Connections are then held for at most a second, so the pool keeps turning over and other endpoints recover. Checkouts with a promo code still fail while the partner is slow, and at high checkout concurrency the pool can still saturate.',
    },
    {
      id: 'bigger-pool',
      text: 'Raise maximum-pool-size from 20 to 100',
      effect: 'harmful',
      why: 'Six pods × 100 exceeds the PostgreSQL connection limit, so connection attempts start failing outright, and each open transaction also holds back vacuum. The new pool fills just as the old one did.',
    },
    {
      id: 'restart-pods',
      text: 'Restart the pods',
      effect: 'neutral',
      why: 'Already happened twice. The pool refills within seconds because the cause is still present.',
    },
    {
      id: 'scale-out',
      text: 'Scale order-service from 6 to 12 pods',
      effect: 'neutral',
      why: 'Adds 120 more connections that will be pinned in the same way, and moves the service closer to the database connection limit.',
    },
    {
      id: 'kill-sessions',
      text: 'Terminate the idle-in-transaction sessions in PostgreSQL',
      effect: 'harmful',
      why: 'Those sessions belong to in-flight checkouts. Killing them fails the requests and leaves HikariCP with dead connections to detect, while new requests immediately take their place.',
    },
  ],

  fixes: [
    {
      id: 'move-call-out',
      text: 'Restructure checkout so the partner call happens outside any database transaction (confirm price first, then a short transaction to persist)',
      quality: 'root',
      why: 'A transaction should span only database work. With the call outside, a slow partner can no longer pin connections, whatever its latency.',
    },
    {
      id: 'timeouts-breaker',
      text: 'Give the pricing client a tight timeout budget, a circuit breaker and its own bulkhead',
      quality: 'defense',
      why: 'Bounds the damage of any slow dependency and isolates it from unrelated endpoints. Necessary, but with the call still inside the transaction a 1-second hold per checkout remains a scaling limit.',
    },
    {
      id: 'leak-detection',
      text: 'Enable HikariCP leak-detection-threshold and alert on pending threads and on idle-in-transaction age',
      quality: 'defense',
      why: 'Would have logged a stack trace pointing at `placeOrder` the first time a connection was held for more than a few seconds, and would page before customers notice.',
    },
    {
      id: 'review-rule',
      text: 'Add a review and test rule: no remote calls inside @Transactional; verify with an architecture test',
      quality: 'defense',
      why: 'Addresses how the defect got in. An ArchUnit-style rule or an integration test that delays the stubbed partner makes the class of mistake visible before release.',
    },
    {
      id: 'pool-size',
      text: 'Permanently increase the pool size and the PostgreSQL connection limit',
      quality: 'cosmetic',
      why: 'Moves the threshold without removing the coupling. Larger pools usually reduce database throughput beyond a small multiple of its core count.',
    },
    {
      id: 'open-in-view',
      text: 'Enable spring.jpa.open-in-view so connections are managed per request',
      quality: 'harmful',
      why: 'Open-in-view keeps the persistence context, and typically a connection, for the entire request including view rendering. It widens the window in which a connection is held.',
    },
  ],

  notesRubric: [
    { id: 'mechanism', text: 'Explains the mechanism: connection held for the duration of the HTTP call because the call is inside the transaction', weight: 3, level: 'must' },
    { id: 'trigger-vs-cause', text: 'Distinguishes the trigger (partner slowness) from the root cause (transaction scope)', weight: 2, level: 'must' },
    { id: 'blast-radius', text: 'Explains why unrelated endpoints failed (shared pool), and why the database looked idle', weight: 2, level: 'senior' },
    { id: 'evidence', text: 'Cites the evidence that rules out a slow database and a leak', weight: 2, level: 'senior' },
    { id: 'latent', text: 'Notes that the defect was latent since the 11:05 deployment and why tests did not catch it', weight: 1, level: 'staff' },
  ],

  debrief: {
    narrative:
      'Version 4.18.0 added a call to an external pricing API in the middle of `placeOrder`, which is `@Transactional`. Spring opens the transaction, and with it borrows a connection from HikariCP, when the method is entered, and returns it only after commit. While the partner answered in tens of milliseconds, nobody noticed that every checkout now held a connection across a network call.\n\nAt 14:12 the partner slowed to about 40 seconds per call, within the client\'s 60-second read timeout. Each pod has 20 connections; 20 concurrent checkouts per pod were enough to pin all of them. From then on every request needing the database, including simple reads, queued in `HikariPool.getConnection` for 30 seconds and failed.\n\nThe database itself was nearly idle: 116 of its 120 sessions were **idle in transaction**, waiting for an application that was waiting for someone else. That combination, pool exhausted, database idle, sessions idle in transaction, is the signature of non-database work inside a transaction.',
    idealPath: ['deploys', 'check-pool', 'check-db', 'trace'],
    prevention:
      '- Keep transactions free of remote calls. Where a call must be coordinated with a write, use an outbox, or split into confirm-then-persist with compensation.\n- Every outbound call needs a timeout derived from the caller\'s own latency budget; 60 seconds is never right on a request path.\n- Isolate dependencies with bulkheads so one slow integration cannot consume a shared resource.\n- Alert on `hikaricp_connections_pending` and on PostgreSQL idle-in-transaction age; set `idle_in_transaction_session_timeout` as a backstop.\n- Test with fault injection: delay the stubbed dependency and assert that unrelated endpoints stay healthy.',
    interviewAngle:
      'Interviewers use this incident to see whether you can separate a trigger from a cause and whether you reach for evidence before action. Strong answers state the signature ("pool exhausted but the database is idle"), name the two queries or metrics that confirm it, mitigate by removing the coupling rather than enlarging the pool, and then talk about the design rule: a transaction boundary is a resource-holding boundary.',
  },

  references: [
    { title: 'HikariCP wiki: About Pool Sizing', url: 'https://github.com/brettwooldridge/HikariCP/wiki/About-Pool-Sizing', kind: 'official' },
    { title: 'HikariCP README: configuration (connectionTimeout, leakDetectionThreshold)', url: 'https://github.com/brettwooldridge/HikariCP#gear-configuration-knobs-baby', kind: 'official' },
    { title: 'PostgreSQL documentation: idle_in_transaction_session_timeout', url: 'https://www.postgresql.org/docs/current/runtime-config-client.html', kind: 'official' },
  ],
  review: { status: 'verified', method: 'reasoning', on: '2026-12-06' },
})
