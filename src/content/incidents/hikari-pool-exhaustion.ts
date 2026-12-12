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
      '`order-service` is a Spring Boot 3 application on Java 21, running 6 pods behind a gateway. It stores orders in PostgreSQL through Spring Data JPA with a HikariCP pool, and calls `partner-pricing`, an external HTTP API operated by another company, to confirm promotional prices. Order events are published to Kafka through a transactional outbox. At this time of day each pod serves about 60 database reads and 8 checkouts per second, half of the checkouts with a promo code. The gateway gives up on a request after 30 s. PostgreSQL (8 vCPU) has `max_connections = 400`, 3 of them reserved for superusers; besides order-service, the outbox relay, reporting jobs and monitoring hold 25 connections.',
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
      caption: 'order-service application log, pod order-service-7c9f-2xk4q, around the start of the incident. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident). The exception text has the form HikariCP 7.1.0 printed in a local run (docs/verification/part7d).',
      exhibit: {
        id: 'app-log',
        kind: 'code',
        language: 'plaintext',
        title: 'order-service log',
        code: code`
          14:16:02.118 WARN  [http-nio-8080-exec-41] o.h.e.jdbc.spi.SqlExceptionHelper : SQL Error: 0, SQLState: null
          14:16:02.118 ERROR [http-nio-8080-exec-41] o.h.e.jdbc.spi.SqlExceptionHelper : HikariPool-1 - Connection is not available, request timed out after 30001ms (total=20, active=20, idle=0, waiting=178)
          14:16:02.121 ERROR [http-nio-8080-exec-41] c.a.orders.api.OrderController : POST /orders failed
            org.springframework.transaction.CannotCreateTransactionException: Could not open JPA EntityManager for transaction
            Caused by: java.sql.SQLTransientConnectionException: HikariPool-1 - Connection is not available, request timed out after 30001ms (total=20, active=20, idle=0, waiting=178)
          14:16:02.640 ERROR [http-nio-8080-exec-77] c.a.orders.api.OrderController : GET /orders/8841207 failed
            Caused by: java.sql.SQLTransientConnectionException: HikariPool-1 - Connection is not available, request timed out after 30001ms (total=20, active=20, idle=0, waiting=178)
          14:16:03.007 WARN  [http-nio-8080-exec-12] c.a.orders.pricing.PricingClient : partner-pricing responded in 41873 ms
          14:16:03.912 ERROR [http-nio-8080-exec-90] c.a.orders.api.OrderController : POST /orders failed
            Caused by: java.sql.SQLTransientConnectionException: HikariPool-1 - Connection is not available, request timed out after 30002ms (total=20, active=20, idle=0, waiting=177)
        `,
      },
    },
    {
      category: 'resources',
      caption: 'CPU and heap of order-service pods, averaged, 14:00 to 14:30. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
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
      caption: 'HikariCP pool gauges for one pod, 14:00 to 14:30. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'hikari-metrics',
        kind: 'series',
        title: 'hikaricp_connections (pod order-service-7c9f-2xk4q)',
        xLabel: 'minutes after 14:00',
        unit: 'connections / threads',
        measure: 'gauge',
        description:
          'Micrometer gauges of the HikariCP pool, scraped every 15 s: connections lent out (active), connections in the pool and free (idle), and threads waiting in getConnection (pending). Pool size 20.',
        series: [
          { name: 'active', points: [[0, 4], [5, 5], [10, 4], [12, 9], [14, 17], [16, 20], [20, 20], [25, 20], [30, 20]] },
          { name: 'idle', points: [[0, 16], [5, 15], [10, 16], [12, 11], [14, 3], [16, 0], [20, 0], [25, 0], [30, 0]] },
          { name: 'pending (threads waiting)', points: [[0, 0], [5, 0], [10, 0], [12, 0], [14, 2], [16, 178], [20, 179], [24, 178], [30, 178]] },
        ],
        markers: [{ x: 12, label: 'partner slow' }],
      },
    },
    {
      category: 'db-metrics',
      caption: 'PostgreSQL server view at 14:24. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'pg-activity',
        kind: 'table',
        title: 'PostgreSQL: pg_stat_activity summary and host metrics',
        columns: ['Metric', 'Value', 'Normal range'],
        rows: [
          ['CPU utilisation', '6%', '25 to 40%'],
          ['max_connections (3 reserved for superusers)', 400, 400],
          ['Connections from other clients (outbox relay, reporting, monitoring)', 25, '20 to 30'],
          ['Connections from order-service', '120 of 120', '120 (fixed pool of 20 per pod)'],
          ['  state = active (executing a query)', 0, '0 to 3'],
          ['  state = idle in transaction', 116, '17 to 25'],
          ['  state = idle', 4, '95 to 103'],
          ['Longest "idle in transaction" age', '47 s', '< 0.2 s'],
          ['Lock waits', 0, '0'],
          ['Query p99 (pg_stat_statements)', '3.1 ms', '2 to 5 ms'],
        ],
      },
    },
    {
      category: 'traces',
      caption: 'Trace of one failed-slow `POST /orders` request that did obtain a connection. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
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
      caption: 'Relevant application configuration of order-service 4.18.0. Exhibit data: illustrative.',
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
                # minimum-idle not set: it defaults to maximum-pool-size (a fixed pool)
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
      caption: 'The order placement method as changed in 4.18.0. Exhibit data: illustrative.',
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
              if (cmd.promoCode() != null) {
                  ConfirmedPrice price = pricingClient.confirm(order.id(), cmd.promoCode());
                  order.confirmPrice(price);
              }

              outbox.save(OutboxEvent.orderPlaced(order));
              return OrderConfirmation.of(order);
          }
        `,
      },
    },
    {
      category: 'deploys',
      caption: 'Deployments in the last 48 hours. Exhibit data: illustrative.',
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
      caption: 'Kafka metrics for the order-events topic, 14:00 to 14:30. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'kafka-metrics',
        kind: 'table',
        title: 'Kafka: order-events',
        columns: ['Metric', '14:00', '14:15', '14:30'],
        rows: [
          ['Produce rate (records/s)', 48, 28, 6],
          ['Consumer group lag (fulfilment)', 0, 0, 0],
          ['Under-replicated partitions', 0, 0, 0],
          ['Broker request p99 (ms)', 4, 4, 3],
        ],
      },
    },
    {
      category: 'logs',
      caption: 'Thread dump summary of pod order-service-7c9f-2xk4q at 14:24, with a real jstack excerpt for comparison. Exhibit data: the summary is synthetic but consistent; the excerpt is observed in a local run (JDK 21.0.5, HikariCP 7.1.0).',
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
               at c.a.orders.OrderService.placeOrder(OrderService.java:62)
               at ...TransactionInterceptor.invoke

          178 threads  TIMED_WAITING (parking)
               at com.zaxxer.hikari.util.ConcurrentBag.borrow
               at com.zaxxer.hikari.pool.HikariPool.getConnection
               at ...JpaTransactionManager.doBegin

            2 threads  RUNNABLE (writing the error response of a timed-out request)

          ---- For comparison, observed: jstack -l of a local reproduction (JDK 21.0.5, HikariCP 7.1.0,
          ---- pool of 2; two threads hold a connection across a 60 s sleep, three wait). "..." marks omitted frames.

          "order-sync-1" #26 [5572] daemon prio=5 os_prio=0 cpu=15.62ms elapsed=3.63s ... waiting on condition
             java.lang.Thread.State: TIMED_WAITING (sleeping)
              ...
              at java.lang.Thread.sleep(java.base@21.0.5/Thread.java:509)
              at PoolExhaustion.slowRemoteCall(PoolExhaustion.java:19)
              at PoolExhaustion.syncOrders(PoolExhaustion.java:25)
              ...
             Locked ownable synchronizers:
              - None

          "checkout-1" #29 [23732] daemon prio=5 os_prio=0 cpu=0.00ms elapsed=3.13s ... waiting on condition
             java.lang.Thread.State: TIMED_WAITING (parking)
              ...
              - parking to wait for  <0x0000000620b432b0> (a java.util.concurrent.SynchronousQueue$Transferer)
              ...
              at java.util.concurrent.SynchronousQueue.poll(java.base@21.0.5/SynchronousQueue.java:338)
              at com.zaxxer.hikari.util.ConcurrentBag.borrow(ConcurrentBag.java:192)
              at com.zaxxer.hikari.pool.HikariPool.getConnection(HikariPool.java:160)
              ...
              at com.zaxxer.hikari.HikariDataSource.getConnection(HikariDataSource.java:99)
              at PoolExhaustion.checkout(PoolExhaustion.java:33)
              ...

          Pool MXBean at 2, 4, 6 and 8 s: active=2 idle=0 total=2 awaiting=3
        `,
      },
    },
    {
      category: 'logs',
      caption: 'Log of one canary pod restarted with `leak-detection-threshold: 5000`, the two lines for one connection. Exhibit data: illustrative; the message text is the one in the HikariCP 7.1.0 jar (ProxyLeakTask), not captured from a run.',
      exhibit: {
        id: 'leak-log',
        kind: 'code',
        language: 'plaintext',
        title: 'order-service log, canary pod order-service-7c9f-9tq2m',
        code: code`
          14:27:41.611 WARN  [HikariPool-1:housekeeper] com.zaxxer.hikari.pool.ProxyLeakTask : Connection leak detection triggered for org.postgresql.jdbc.PgConnection@6a1f3e2b on thread http-nio-8080-exec-17, stack trace follows
          java.lang.Exception: Apparent connection leak detected
              at com.zaxxer.hikari.HikariDataSource.getConnection(HikariDataSource.java:99)
              at org.hibernate.engine.jdbc.connections.internal.DatasourceConnectionProviderImpl.getConnection(...)
              ...
              at org.springframework.orm.jpa.JpaTransactionManager.doBegin(JpaTransactionManager.java:...)
              ...
              at c.a.orders.OrderService$$SpringCGLIB$$0.placeOrder(<generated>)
              at c.a.orders.api.OrderController.placeOrder(OrderController.java:37)
          14:28:18.611 INFO  [http-nio-8080-exec-17] com.zaxxer.hikari.pool.ProxyLeakTask : Previously reported leaked connection org.postgresql.jdbc.PgConnection@6a1f3e2b on thread http-nio-8080-exec-17 was returned to the pool (unleaked)
        `,
      },
    },
    {
      category: 'db-metrics',
      caption: 'Pool gauges, PostgreSQL sessions and checkout results, ten minutes after promotional price confirmation was switched off at 14:31, beside 14:24. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'after-disable-feature',
        kind: 'table',
        title: 'After the feature flag (14:41)',
        columns: ['Metric', '14:24', '14:41'],
        rows: [
          ['hikaricp_connections_active, per pod (pool 20)', 20, 3],
          ['hikaricp_connections_pending, per pod', 178, 0],
          ['hikaricp_connections_timeout_total, increase per minute, all pods', 678, 0],
          ['PostgreSQL sessions idle in transaction', 116, 19],
          ['Longest "idle in transaction" age', '47 s', '0.1 s'],
          ['Checkouts committed per second (outbox events)', 6, 48],
          ['POST /orders error rate at the gateway', '94%', '0%'],
          ['POST /orders p99 at the gateway', '30.4 s', '0.1 s'],
        ],
      },
    },
    {
      category: 'db-metrics',
      caption: 'Pool gauges, PostgreSQL sessions and checkout results, ten minutes after the pricing read timeout was lowered to 1 s, beside 14:24. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'after-short-timeout',
        kind: 'table',
        title: 'After pricing.read-timeout = 1s (14:44)',
        columns: ['Metric', '14:24', '14:44'],
        rows: [
          ['hikaricp_connections_active, per pod (pool 20)', 20, 7],
          ['hikaricp_connections_pending, per pod', 178, 0],
          ['hikaricp_connections_timeout_total, increase per minute, all pods', 678, 0],
          ['PostgreSQL sessions idle in transaction', 116, 43],
          ['Longest "idle in transaction" age', '47 s', '1.1 s'],
          ['partner-pricing calls ending in a read timeout', 'none yet', '100%'],
          ['Checkouts committed per second (outbox events)', 6, 24],
          ['POST /orders error rate at the gateway', '94%', '50%'],
          ['Error rate of all order-service requests', '94%', '6%'],
        ],
      },
    },
    {
      category: 'db-metrics',
      caption: 'PostgreSQL connections and checkout results after maximum-pool-size was raised to 100 and the pods were restarted, beside 14:24. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'after-bigger-pool',
        kind: 'table',
        title: 'After maximum-pool-size = 100 (14:38)',
        columns: ['Metric', '14:24 (pool 20)', '14:38 (pool 100)'],
        rows: [
          ['Connections in use, non-superuser slots', '145 of 397', '397 of 397'],
          ['  from order-service (6 pods)', 120, 372],
          ['  from other clients', 25, 25],
          ['  state = idle in transaction', 116, 366],
          ['Connection attempts refused with SQLSTATE 53300 (too_many_connections)', 0, 'continuous'],
          ['New connections from reporting jobs and non-superuser admin sessions', 'accepted', 'refused'],
          ['Superuser-reserved slots (the route to pg_terminate_backend)', '3 free', '3 free'],
          ['hikaricp_connections_pending, per pod with a full pool', 178, 98],
          ['Checkouts committed per second (outbox events)', 6, 18],
          ['POST /orders error rate at the gateway', '94%', '82%'],
        ],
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
      kind: 'pools',
      rationale: 'The log line says the pool is exhausted. The gauges show when it started and that it is saturated, not leaking slowly: active jumped to the maximum within minutes.',
    },
    {
      id: 'check-db',
      label: 'Check PostgreSQL: load, sessions by state, locks, slow queries',
      costMinutes: 5,
      reveals: ['pg-activity'],
      value: 'key',
      kind: 'db-sessions',
      rationale: 'This separates "the database is slow" from "the application is holding connections". An idle database with nearly all sessions idle in transaction points at the application doing something else while a transaction is open.',
    },
    {
      id: 'trace',
      label: 'Open a distributed trace of a slow POST /orders request',
      costMinutes: 4,
      reveals: ['trace-order'],
      value: 'key',
      kind: 'traces',
      rationale: 'The trace shows directly what happens between obtaining the connection and committing: a 42-second HTTP call inside the transaction span.',
    },
    {
      id: 'thread-dump',
      label: 'Take a thread dump of one pod',
      costMinutes: 5,
      reveals: ['thread-dump'],
      value: 'supporting',
      kind: 'thread-dump',
      rationale: 'Confirms the picture from a different angle: exactly pool-size threads are blocked in a socket read inside a transaction, and everyone else waits for a connection. Valuable when tracing is not available.',
    },
    {
      id: 'deploys',
      label: 'Review recent deployments and their change descriptions',
      costMinutes: 2,
      reveals: ['deploy-history'],
      value: 'supporting',
      kind: 'deploys',
      rationale: 'Cheap and usually worth doing first. It surfaces the change that introduced the partner call into checkout, though the deployment was three hours before the incident, so it does not explain the timing alone.',
    },
    {
      id: 'read-code',
      label: 'Read the order placement code and the service configuration',
      costMinutes: 6,
      reveals: ['order-code', 'app-config'],
      value: 'supporting',
      kind: 'config',
      rationale: 'Shows the mechanism in full: an HTTP call with a 60-second read timeout inside `@Transactional`, with a pool of 20 and 200 request threads.',
    },
    {
      id: 'leak-detection',
      label: 'Restart one canary pod with leak-detection-threshold set to 5 s and read its log',
      costMinutes: 6,
      reveals: ['leak-log'],
      value: 'supporting',
      kind: 'pools',
      rationale: 'Another way to find where connections are held: once a connection has been out longer than the threshold, HikariCP logs the stack of the code that borrowed it, and here that is `placeOrder`. The word "leak" misleads: the second line, 37 s later, shows the same connection returned. A connection held across a slow call is reported exactly like a leak until it comes back.',
    },
    {
      id: 'kafka',
      label: 'Inspect Kafka broker and consumer lag metrics',
      costMinutes: 4,
      reveals: ['kafka-metrics'],
      value: 'low',
      kind: 'broker',
      rationale: 'Kafka is healthy. The falling produce rate is a consequence of orders not being placed, not a cause. Nothing in the alert or the logs pointed here.',
    },
    {
      id: 'restart',
      label: 'Restart all order-service pods and watch whether it recovers',
      costMinutes: 6,
      reveals: [],
      value: 'misleading',
      kind: 'other',
      rationale: 'Kubernetes already restarted two pods without effect. A restart frees the connections for a few seconds, after which the same requests fill the pool again. It costs time and discards the thread state you would want to inspect.',
    },
    {
      id: 'increase-db',
      label: 'Ask the DBA team to investigate database performance',
      costMinutes: 8,
      reveals: [],
      value: 'misleading',
      kind: 'other',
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
      why: 'The pool handled normal load with 4 to 5 active connections. With connections held for 40 seconds each, any realistic pool size is exhausted; a larger one only delays it and risks exhausting PostgreSQL\'s own connection limit. At 4 promo checkouts per second per pod and 42 s per call, a pod would need about 170 connections, and six such pools would be more than twice the server\'s 400.',
    },
    {
      id: 'db-slow',
      statement: 'PostgreSQL is overloaded or blocked by locks, so queries take too long and connections pile up.',
      verdict: 'wrong',
      why: 'Database CPU is at 6%, there are no lock waits, and query p99 is 3 ms. At the moment of the snapshot no order-service session is executing a query.',
    },
    {
      id: 'connection-leak',
      statement: 'Version 4.18.0 leaks connections: some code path never returns them to the pool.',
      verdict: 'wrong',
      why: 'A leak grows gradually from the time of the deployment at 11:05. Here the pool was healthy for three hours and saturated within four minutes of the partner slowing down. The trace also shows connections being returned after commit. Leak detection, if switched on, reports these connections as "apparent" leaks too, and then reports each one returned to the pool about 37 s later.',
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
      consequence:
        'The flag reaches all pods within a minute and checkouts no longer call the partner; promo codes are not applied. Pending threads fall to 0 within one connection timeout, about 3 of 20 connections per pod are in use, idle-in-transaction sessions drop to about 19, the normal share of borrowed connections, outbox events return to about 48 per second and the gateway error rate to normal.',
      evidence: ['after-disable-feature'],
    },
    {
      id: 'short-timeout',
      text: 'Lower the pricing client read timeout to about 1 second by configuration and restart',
      effect: 'reduces',
      why: 'Connections are then held for at most a second, so the pool keeps turning over and other endpoints recover. Checkouts with a promo code still fail while the partner is slow, and at high checkout concurrency the pool can still saturate.',
      consequence:
        'After the configuration change and a rolling restart, every partner call gives up after 1 s. Connections turn over again: about 7 of 20 are in use per pod and nothing waits. Reads and checkouts without a promo code succeed. Checkouts with a promo code fail after about a second, so half of POST /orders still fail, and outbox events settle at about 24 per second.',
      evidence: ['after-short-timeout'],
    },
    {
      id: 'bigger-pool',
      text: 'Raise maximum-pool-size from 20 to 100',
      effect: 'harmful',
      why: 'Six pods × 100 exceeds the PostgreSQL connection limit, so connection attempts start failing outright, and each open transaction also holds back vacuum. The new pool fills just as the old one did.',
      consequence:
        'Each restarted pod fills its new pool with checkouts waiting on the partner within about 25 s. The database runs out of connection slots: 372 connections from order-service and 25 from other clients use all 397 non-superuser slots, almost all of the order-service sessions idle in transaction. Further connection attempts, from the remaining order-service pods and from reporting jobs and non-superuser admin sessions, are refused with SQLSTATE 53300. Only the 3 superuser-reserved slots remain, and they are the route to `pg_terminate_backend` if sessions have to be cleared. A few more checkouts commit each second than before, and the gateway error rate stays above 80%.',
      evidence: ['after-bigger-pool'],
    },
    {
      id: 'restart-pods',
      text: 'Restart the pods',
      effect: 'neutral',
      why: 'Already happened twice. The pool refills within seconds because the cause is still present.',
      consequence:
        'Each restarted pod opens its 20 connections and serves requests for a few seconds. About 5 s after it starts, all 20 are held by checkouts waiting on the partner, and its pending gauge climbs back to about 178.',
    },
    {
      id: 'scale-out',
      text: 'Scale order-service from 6 to 12 pods',
      effect: 'neutral',
      why: 'Adds 120 more connections that will be pinned in the same way, and moves the service closer to the database connection limit.',
      consequence:
        'The new pods start, their pools fill with checkouts waiting on the partner within seconds, and their gauges look like those of the first six. Connections from order-service rise from 120 to 240, leaving 132 of the 397 non-superuser slots free.',
    },
    {
      id: 'kill-sessions',
      text: 'Terminate the idle-in-transaction sessions in PostgreSQL',
      effect: 'harmful',
      why: 'Those sessions belong to in-flight checkouts. Killing them fails the requests and leaves HikariCP with dead connections to detect, while new requests immediately take their place.',
      consequence:
        'The terminated checkouts fail and roll back. HikariCP discards the broken connections and opens new ones, and within seconds those are held by the next checkouts waiting on the partner, so the idle-in-transaction count climbs back to about 116.',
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
      'Version 4.18.0 added a call to an external pricing API in the middle of `placeOrder`, which is `@Transactional`. Spring opens the transaction, and with it borrows a connection from HikariCP, when the method is entered, and returns it only after commit. While the partner answered in tens of milliseconds, nobody noticed that every checkout with a promo code now held a connection across a network call.\n\nAt 14:12 the partner slowed to about 40 seconds per call, within the client\'s 60-second read timeout. Each pod has 20 connections; 20 concurrent checkouts per pod were enough to pin all of them. From then on every request needing the database, including simple reads, queued in `HikariPool.getConnection` for 30 seconds and failed.\n\nThe database itself was nearly idle: 116 of its 120 sessions were **idle in transaction**, waiting for an application that was waiting for someone else. That combination, pool exhausted, database idle, sessions idle in transaction, is the signature of non-database work inside a transaction.',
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
  lab: {
    startingHypotheses: [
      'PostgreSQL is overloaded or blocked by locks.',
      'The pool of 20 connections is too small for the traffic.',
      'Version 4.18.0 leaks connections.',
      'Something checkout waits for has become slow while the request holds a connection.',
      'The partner-pricing slowdown is failing checkouts directly, and only checkouts.',
    ],
    misleading: [
      {
        exhibit: 'app-log',
        explanation:
          'The error is a `SQLTransientConnectionException` raised from the JPA layer, which reads as a database problem. It is raised before any SQL is sent: the thread waited 30 s for a pooled connection and got none. `total=20, active=20, idle=0, waiting=178` describes the pool inside the pod, not the server.',
      },
      {
        exhibit: 'hikari-metrics',
        explanation:
          'Active pinned at the maximum of 20 with 178 threads waiting looks like a pool that is simply too small. The same pool ran at 4 or 5 active connections an hour earlier. What changed is how long each connection is held: at 4 promo checkouts per second and 42 s per partner call a pod would need about 170 connections, which no pool size, and no database, should provide.',
      },
      {
        exhibit: 'leak-log',
        explanation:
          'HikariCP calls it an "apparent connection leak", but the next line shows the same connection returned 37 s later. The threshold only measures how long a connection has been out, so a connection held across a 42 s call is reported exactly like a leak.',
      },
    ],
    recovery: {
      signals:
        '`hikaricp_connections_pending` back to 0 and active back to about 3 to 5 per pod; no new `SQLTransientConnectionException`; PostgreSQL idle-in-transaction sessions back to about 20 (the normal share of borrowed connections) with the longest age under a second; gateway error rate and p99 back to normal for both POST /orders and GET /orders; outbox events back to about 48 per second, which shows checkouts committing again. While partner-pricing stays degraded keep watching pending threads and idle-in-transaction age and, if the mitigation was the short timeout, the pricing timeout rate and the share of failing promo checkouts. Look for orders that committed after the gateway had already returned an error: customers may have retried them.',
      rootCause:
        'The feature flag takes the partner call out of the transaction for now. The short timeout only caps how long a connection is held, at about 1 s, so the pool saturates again at about four times today\'s promo checkout rate. The root cause is the transaction boundary: the remote call runs while a connection is borrowed. It is removed when checkout confirms the price outside any transaction and then persists in a short one, with a timeout derived from the request budget, a circuit breaker and a bulkhead for the partner, and alerts on pending threads and idle-in-transaction age.',
    },
    rubric: {
      evidence: [
        {
          id: 'ev-pool-vs-db',
          text: 'Puts the pool gauges beside PostgreSQL session states: pool exhausted while the server is idle, with sessions idle in transaction',
          weight: 3,
          level: 'must',
        },
        {
          id: 'ev-hold-site',
          text: 'Finds where the connections are held (trace, thread dump or leak-detection stack) instead of inferring it from the error message',
          weight: 2,
          level: 'must',
        },
        {
          id: 'ev-timing',
          text: 'Aligns the saturation with the partner slowdown at 14:12, not with the 11:05 deployment',
          weight: 1,
          level: 'senior',
        },
      ],
      reasoning: [
        {
          id: 're-leak-vs-hold',
          text: 'Distinguishes a long hold from a leak: connections come back, and saturation followed the partner, not the deployment',
          weight: 3,
          level: 'must',
        },
        {
          id: 're-littles-law',
          text: 'Uses arrival rate × hold time to show that any realistic pool saturates once a call holds a connection for tens of seconds',
          weight: 2,
          level: 'senior',
        },
        {
          id: 're-connection-budget',
          text: 'Checks pool size × pods, plus other clients and rollout surge, against max_connections before proposing a larger pool or more pods',
          weight: 2,
          level: 'senior',
        },
      ],
      recovery: [
        {
          id: 'rc-remove-coupling',
          text: 'Mitigates by taking the call out of the transaction (flag or rollback) or capping it, not by enlarging the pool or restarting',
          weight: 3,
          level: 'must',
        },
        {
          id: 'rc-verify-signals',
          text: 'Verifies recovery with pending threads, idle-in-transaction age and the error rate of endpoints that do not call the partner',
          weight: 2,
          level: 'must',
        },
        {
          id: 'rc-side-effects',
          text: 'Accounts for orders committed after the gateway timed out, and for promotions not applied while the flag is off',
          weight: 1,
          level: 'staff',
        },
      ],
    },
    postmortem: {
      contributing:
        '- 4.18.0 put a remote call inside `@Transactional`, so every checkout with a promo code held a pooled connection for the length of the call.\n- The pricing client\'s 60 s read timeout was longer than both the 30 s connection timeout and the 30 s gateway timeout, so a slow partner could pin connections far longer than any caller would wait.\n- One pool served every endpoint, so a slow promotional dependency took down reads as well.\n- Nothing alerted on pending threads or idle-in-transaction age, and leak detection was off.\n- Tests stubbed the partner with instant responses.',
      detection:
        'The defect was latent from 11:05 and harmless while the partner answered in about 80 ms. The pool saturated at about 14:15:30, the first connection timeouts were logged at 14:16 and the page came at 14:21, after five minutes of the error-rate rule. An alert on `hikaricp_connections_pending` above zero for a minute, or on idle-in-transaction age above a few seconds, would have fired at about 14:15, before most customers saw errors. The liveness restarts at 14:23 discarded thread state without helping.',
      actions:
        '- Confirm the price before a short persistence transaction, and add an architecture test that forbids remote clients inside `@Transactional`.\n- Derive the pricing timeout from the checkout latency budget (around 1 s) and add a circuit breaker and a bulkhead.\n- Alert on pending threads, connection timeouts and idle-in-transaction age; set `idle_in_transaction_session_timeout` as a backstop.\n- Run with `leak-detection-threshold` at a few seconds in production.\n- Keep pool size × maximum pods, including rollout surge, below `max_connections` minus other clients, and record that budget.\n- Make checkout idempotent and reconcile orders committed after a gateway timeout.',
    },
  },
  review: {
    status: 'reviewed',
    method: 'docs',
    on: '2026-12-12',
    by: 'second-model',
    checks: ['claims', 'references'],
    fingerprint: 'c98ab1859c1b9edc',
    limitations:
      'Enrichment (P7B.3) reviewed by an independent model against the HikariCP README and PostgreSQL docs; jstack excerpt matched to a real HikariCP 7.1.0 run; consistency script rerun; findings applied and re-reviewed. Other exhibits are synthetic but consistent. No human review.',
  },
})
