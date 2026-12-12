import { code, defineIncident } from '@/content/define'

export default defineIncident({
  id: 'incident-hibernate-n-plus-one',
  rev: 2,
  title: 'Order list latency creeps up for the largest merchants',
  module: 'spring-hibernate',
  subtopic: 'jpa-persistence',
  difficulty: 'intermediate',
  tags: ['hibernate', 'lazy-loading', 'fetching', 'dto-mapping', 'pg-stat-statements', 'query-count'],

  alert:
    '**Latency SLO alert, Wednesday 13:52 UTC:** p99 of `GET /api/v1/merchants/{id}/orders?status=OPEN` on `merchant-portal-api` has been above 1.5 s for 15 minutes (currently 1.93 s). Two large merchants have opened tickets saying that their order dashboard "takes seconds to refresh". Error rate is normal.',

  context: {
    summary:
      '`merchant-portal-api` is a Spring Boot 3 application (Hibernate 6, Spring Data JPA, HikariCP) running 6 pods. Merchants keep a dashboard open that reloads their list of open orders every 30 seconds, which produces about 40 requests per second on this endpoint. The endpoint is not paged today: it returns every open order of the merchant in one response. Paging with a capped page size is on the dashboard team\'s roadmap, so any fix must keep working once a page size is added. Data lives in a PostgreSQL 16 primary with 2 vCPUs and `max_connections = 200`. A seasonal sales campaign started on Monday.',
    graph: {
      nodes: [
        { id: 'client', kind: 'client', label: 'Merchant dashboard (browser)', pos: [0, 140] },
        { id: 'gw', kind: 'api-gateway', label: 'API gateway', pos: [220, 140] },
        { id: 'portal', kind: 'service', label: 'merchant-portal-api (6 pods)', instances: 6, pos: [440, 140] },
        { id: 'pg', kind: 'sql-db', label: 'PostgreSQL 16 (2 vCPU)', pos: [680, 140] },
        { id: 'mon', kind: 'monitoring', label: 'Prometheus, tracing', pos: [440, 280] },
      ],
      edges: [
        { id: 'e1', from: 'client', to: 'gw', kind: 'sync', label: 'every 30 s' },
        { id: 'e2', from: 'gw', to: 'portal', kind: 'sync' },
        { id: 'e3', from: 'portal', to: 'pg', kind: 'sync', label: 'JPA / HikariCP' },
        { id: 'e4', from: 'mon', to: 'portal', kind: 'observes' },
      ],
    },
  },

  timeline: [
    { at: 'Thu 12 Nov 10:30', text: 'merchant-portal-api 3.27.0 deployed (rolling). No alerts.' },
    { at: 'Mon 16 Nov 08:00', text: 'Seasonal sales campaign starts. Order volume rises through the week.' },
    { at: 'Wed 18 Nov 13:37', text: 'p99 of the order list endpoint crosses 1.5 s.' },
    { at: 'Wed 18 Nov 13:52', text: 'Latency SLO alert fires after 15 minutes above the threshold.' },
    { at: 'Wed 18 Nov 13:58', text: 'Platform team notes that database CPU has been rising for several days and offers to resize the instance.' },
  ],

  evidence: [
    {
      category: 'traces',
      caption: 'Daily latency percentiles of the order list endpoint for the last eleven days. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'latency-series',
        kind: 'series',
        title: 'GET /api/v1/merchants/{id}/orders?status=OPEN, daily latency',
        xLabel: 'days relative to today (0 = Wed 18 Nov, so far)',
        unit: 'ms',
        measure: 'percentile',
        series: [
          { name: 'p99', points: [[-10, 236], [-9, 241], [-8, 229], [-7, 244], [-6, 1020], [-5, 1050], [-4, 1010], [-3, 1080], [-2, 1310], [-1, 1440], [0, 1930]] },
          { name: 'p50', points: [[-10, 21], [-9, 22], [-8, 20], [-7, 22], [-6, 52], [-5, 54], [-4, 51], [-3, 55], [-2, 63], [-1, 68], [0, 74]] },
        ],
      },
    },
    {
      category: 'resources',
      caption: 'CPU of the PostgreSQL primary and of the application pods during the busiest hour of each day. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'cpu-series',
        kind: 'series',
        title: 'CPU utilisation, busiest hour of each day',
        xLabel: 'days relative to today (0 = Wed 18 Nov, so far)',
        unit: '% of capacity',
        measure: 'percentage',
        series: [
          { name: 'PostgreSQL primary (2 vCPU)', points: [[-10, 27], [-9, 28], [-8, 26], [-7, 28], [-6, 46], [-5, 46], [-4, 46], [-3, 46], [-2, 54], [-1, 59], [0, 64]] },
          { name: 'merchant-portal-api pods (average)', points: [[-10, 31], [-9, 32], [-8, 30], [-7, 32], [-6, 45], [-5, 45], [-4, 44], [-3, 45], [-2, 51], [-1, 55], [0, 58]] },
        ],
      },
    },
    {
      category: 'traces',
      caption: 'Trace of one request for a merchant with 412 open orders, captured at 14:02. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'trace-orders',
        kind: 'trace',
        title: 'Trace 4be1…09d, GET /api/v1/merchants/7731/orders?status=OPEN, 512 ms, 417 spans (the viewer collapses 401 consecutive "SELECT order_items" spans; 11 are shown)',
        spans: [
          { id: 'root', service: 'merchant-portal-api', op: 'GET /api/v1/merchants/{id}/orders', startMs: 0, durMs: 512 },
          { id: 'tx', parent: 'root', service: 'merchant-portal-api', op: 'OrderQueryService.openOrders (read-only transaction)', startMs: 2, durMs: 504 },
          { id: 'conn', parent: 'tx', service: 'merchant-portal-api', op: 'HikariPool.getConnection', startMs: 2, durMs: 0.2 },
          { id: 'q0', parent: 'tx', service: 'postgresql', op: 'SELECT orders', startMs: 3, durMs: 9 },
          { id: 'q1', parent: 'tx', service: 'postgresql', op: 'SELECT order_items', startMs: 14, durMs: 1.1 },
          { id: 'q2', parent: 'tx', service: 'postgresql', op: 'SELECT order_items', startMs: 15.2, durMs: 1 },
          { id: 'q3', parent: 'tx', service: 'postgresql', op: 'SELECT order_items', startMs: 16.3, durMs: 1.1 },
          { id: 'q4', parent: 'tx', service: 'postgresql', op: 'SELECT order_items', startMs: 17.5, durMs: 1 },
          { id: 'q5', parent: 'tx', service: 'postgresql', op: 'SELECT order_items', startMs: 18.6, durMs: 1.2 },
          { id: 'q6', parent: 'tx', service: 'postgresql', op: 'SELECT order_items', startMs: 19.9, durMs: 1 },
          { id: 'q7', parent: 'tx', service: 'postgresql', op: 'SELECT order_items', startMs: 21, durMs: 1.1 },
          { id: 'q8', parent: 'tx', service: 'postgresql', op: 'SELECT order_items', startMs: 22.2, durMs: 1 },
          { id: 'q9', parent: 'tx', service: 'postgresql', op: 'SELECT order_items', startMs: 23.3, durMs: 1.1 },
          { id: 'q411', parent: 'tx', service: 'postgresql', op: 'SELECT order_items', startMs: 488.1, durMs: 1 },
          { id: 'q412', parent: 'tx', service: 'postgresql', op: 'SELECT order_items', startMs: 489.2, durMs: 1.1 },
          { id: 'json', parent: 'root', service: 'merchant-portal-api', op: 'Jackson: write response (412 elements)', startMs: 506, durMs: 5 },
        ],
      },
    },
    {
      category: 'logs',
      caption: 'Log of the same request on one pod, with `org.hibernate.SQL` at DEBUG and `hibernate.generate_statistics` switched on for a few minutes. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'sql-log',
        kind: 'code',
        language: 'plaintext',
        title: 'merchant-portal-api log, pod merchant-portal-api-6f5d8c-w7r2t, one request',
        code: code`
          14:02:11.301 DEBUG [http-nio-8080-exec-9] org.hibernate.SQL : select o1_0.id,o1_0.created_at,o1_0.merchant_id,o1_0.status,o1_0.total_amount from orders o1_0 where o1_0.merchant_id=? and o1_0.status=? order by o1_0.created_at desc
          14:02:11.313 DEBUG [http-nio-8080-exec-9] org.hibernate.SQL : select i1_0.order_id,i1_0.id,i1_0.product_name,i1_0.quantity,i1_0.unit_price from order_items i1_0 where i1_0.order_id=?
          14:02:11.314 DEBUG [http-nio-8080-exec-9] org.hibernate.SQL : select i1_0.order_id,i1_0.id,i1_0.product_name,i1_0.quantity,i1_0.unit_price from order_items i1_0 where i1_0.order_id=?
          14:02:11.315 DEBUG [http-nio-8080-exec-9] org.hibernate.SQL : select i1_0.order_id,i1_0.id,i1_0.product_name,i1_0.quantity,i1_0.unit_price from order_items i1_0 where i1_0.order_id=?
          14:02:11.316 DEBUG [http-nio-8080-exec-9] org.hibernate.SQL : select i1_0.order_id,i1_0.id,i1_0.product_name,i1_0.quantity,i1_0.unit_price from order_items i1_0 where i1_0.order_id=?
          14:02:11.318 DEBUG [http-nio-8080-exec-9] org.hibernate.SQL : select i1_0.order_id,i1_0.id,i1_0.product_name,i1_0.quantity,i1_0.unit_price from order_items i1_0 where i1_0.order_id=?
            ... 406 more lines with the same statement on the same thread ...
          14:02:11.789 DEBUG [http-nio-8080-exec-9] org.hibernate.SQL : select i1_0.order_id,i1_0.id,i1_0.product_name,i1_0.quantity,i1_0.unit_price from order_items i1_0 where i1_0.order_id=?
          14:02:11.806 INFO  [http-nio-8080-exec-9] o.h.e.i.StatisticalLoggingSessionEventListener : Session Metrics {
              212400 nanoseconds spent acquiring 1 JDBC connections;
              0 nanoseconds spent releasing 0 JDBC connections;
              6203100 nanoseconds spent preparing 413 JDBC statements;
              478912300 nanoseconds spent executing 413 JDBC statements;
              0 nanoseconds spent executing 0 JDBC batches;
              0 nanoseconds spent performing 0 L2C puts;
              0 nanoseconds spent performing 0 L2C hits;
              0 nanoseconds spent performing 0 L2C misses;
              0 nanoseconds spent executing 0 flushes (flushing a total of 0 entities and 0 collections);
              0 nanoseconds spent executing 0 partial-flushes (flushing a total of 0 entities and 0 collections)
          }
        `,
      },
    },
    {
      category: 'db-metrics',
      caption: 'pg_stat_statements: difference between two snapshots taken at 13:10 and 14:10 today, top five statements by number of calls. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'pg-stat-statements',
        kind: 'table',
        title: 'pg_stat_statements, 13:10 to 14:10 (one hour)',
        columns: ['Query (normalised)', 'Calls', 'Total exec time (ms)', 'Mean exec time (ms)', 'Rows'],
        rows: [
          ['select i1_0.order_id,i1_0.id,… from order_items i1_0 where i1_0.order_id=$1', 19606400, 980320, 0.05, 60779840],
          ['select m1_0.id,… from merchants m1_0 where m1_0.id=$1', 151200, 6048, 0.04, 151200],
          ['select o1_0.id,… from orders o1_0 where o1_0.merchant_id=$1 and o1_0.status=$2 order by o1_0.created_at desc', 144000, 446400, 3.1, 19584000],
          ['insert into orders (created_at,merchant_id,status,total_amount,id) values ($1,$2,$3,$4,$5)', 86400, 25920, 0.3, 86400],
          ['update orders set status=$1 where id=$2', 79200, 19008, 0.24, 79200],
        ],
        caption: 'The order detail page (`GET /orders/{id}`) also loads one order\'s items with the order_items statement: 22,400 of today\'s calls come from it. The same report for the same hour on Monday 9 November lists the order_items statement with 21,300 calls, all from that page.',
      },
    },
    {
      category: 'traces',
      caption: 'Median latency of the endpoint grouped by the number of orders in the response, one hour on version 3.26.4 and the same hour today on 3.27.0. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'latency-by-rows',
        kind: 'table',
        title: 'Latency by response size (13:10 to 14:10)',
        columns: ['Orders in response', 'Share of requests today', 'p50 on 3.26.4 (Mon 9 Nov)', 'p50 on 3.27.0 (today)'],
        rows: [
          ['1 to 50', '58%', '18 ms', '46 ms'],
          ['51 to 200', '27%', '31 ms', '160 ms'],
          ['201 to 800', '12%', '68 ms', '520 ms'],
          ['801 to 2,000', '3%', '190 ms', '1,720 ms'],
        ],
        caption: 'Average orders per response: 71 on Monday 9 November, 136 today.',
      },
    },
    {
      category: 'deploys',
      caption: 'Deployments and infrastructure changes in the last two weeks. Exhibit data: illustrative.',
      exhibit: {
        id: 'deploy-history',
        kind: 'deploys',
        title: 'Change history',
        entries: [
          { at: 'Thu 5 Nov 09:15', service: 'merchant-portal-api', version: '3.26.4', summary: 'Fix CSV export encoding' },
          { at: 'Thu 12 Nov 10:30', service: 'merchant-portal-api', version: '3.27.0', summary: 'Order dashboard: show item count and first product name on each order row' },
          { at: 'Fri 13 Nov 16:05', service: 'api-gateway', version: '2.14.1', summary: 'TLS certificate rotation' },
          { at: 'Mon 16 Nov 08:00', service: 'marketing', version: 'n/a', summary: 'Seasonal campaign goes live (no software change)' },
        ],
      },
    },
    {
      category: 'code',
      caption: 'The entity mapping, the query service and the DTO mapper as of 3.27.0. Exhibit data: illustrative.',
      exhibit: {
        id: 'orders-code',
        kind: 'code',
        language: 'java',
        title: 'Order.java, OrderQueryService.java, OrderSummaryMapper.java (3.27.0)',
        code: code`
          @Entity
          @Table(name = "orders")
          public class Order {
              @Id
              private Long id;

              @ManyToOne(fetch = FetchType.LAZY)
              @JoinColumn(name = "merchant_id")
              private Merchant merchant;

              @OneToMany(mappedBy = "order", fetch = FetchType.LAZY)
              private List<OrderItem> items = new ArrayList<>();

              @Enumerated(EnumType.STRING)
              private OrderStatus status;
              private BigDecimal totalAmount;
              private Instant createdAt;
              // getters omitted
          }

          // OrderQueryService.java (unchanged since 3.20)
          @Transactional(readOnly = true)
          public List<OrderSummaryDto> openOrders(long merchantId) {
              return orders.findByMerchantIdAndStatusOrderByCreatedAtDesc(merchantId, OrderStatus.OPEN)
                      .stream()
                      .map(mapper::toSummary)
                      .toList();
          }

          // OrderSummaryMapper.java
          public OrderSummaryDto toSummary(Order o) {
              return new OrderSummaryDto(
                      o.getId(),
                      o.getStatus(),
                      o.getTotalAmount(),
                      o.getCreatedAt(),
                      o.getItems().size(),                       // added in 3.27.0
                      o.getItems().get(0).getProductName());     // added in 3.27.0
          }
        `,
      },
    },
    {
      category: 'db-metrics',
      caption: 'Execution plans of the two statements behind the endpoint, run by hand on the primary at 14:06. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'explain-plans',
        kind: 'code',
        language: 'sql',
        title: 'EXPLAIN (ANALYZE, BUFFERS)',
        code: code`
          EXPLAIN (ANALYZE, BUFFERS)
          SELECT i1_0.order_id, i1_0.id, i1_0.product_name, i1_0.quantity, i1_0.unit_price
          FROM order_items i1_0 WHERE i1_0.order_id = 918204417;

           Index Scan using order_items_order_id_idx on order_items i1_0  (cost=0.57..12.63 rows=3 width=52) (actual time=0.021..0.024 rows=3 loops=1)
             Index Cond: (order_id = 918204417)
             Buffers: shared hit=5
           Planning Time: 0.071 ms
           Execution Time: 0.041 ms

          EXPLAIN (ANALYZE, BUFFERS)
          SELECT o1_0.id, o1_0.created_at, o1_0.merchant_id, o1_0.status, o1_0.total_amount
          FROM orders o1_0 WHERE o1_0.merchant_id = 7731 AND o1_0.status = 'OPEN'
          ORDER BY o1_0.created_at DESC;

           Index Scan Backward using orders_merchant_status_created_idx on orders o1_0  (cost=0.56..498.20 rows=420 width=45) (actual time=0.030..1.412 rows=412 loops=1)
             Index Cond: ((merchant_id = 7731) AND ((status)::text = 'OPEN'::text))
             Buffers: shared hit=398
           Planning Time: 0.112 ms
           Execution Time: 1.468 ms
        `,
      },
    },
    {
      category: 'db-metrics',
      caption: 'HikariCP and Hibernate metrics of merchant-portal-api, averaged over the pods, for the same hour on two days. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'app-metrics',
        kind: 'table',
        title: 'Connection pool and persistence metrics (13:10 to 14:10)',
        columns: ['Metric', 'Mon 9 Nov (3.26.4)', 'Today (3.27.0)'],
        rows: [
          ['Requests per second on the order list endpoint (all pods)', 38, 40],
          ['hikaricp_connections_active, average per pod', 1.1, 2.2],
          ['hikaricp_connections_active, maximum per pod (pool size 20)', 4, 9],
          ['hikaricp_connections_pending, maximum per pod', 0, 0],
          ['hikaricp_connections_acquire, p99', '0.3 ms', '0.4 ms'],
          ['Connection hold time of one order list request, mean (from traces)', '14 ms', '180 ms'],
          ['Hibernate statistics: prepared statements per request on this endpoint, mean', 1, 137],
        ],
      },
    },
    {
      category: 'traces',
      caption: 'Order list endpoint and database in the half hour after the rollback to 3.26.4 finished, beside the hour before. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'after-rollback',
        kind: 'table',
        title: 'After the rollback to 3.26.4 (14:40 to 15:10)',
        columns: ['Metric', '13:10 to 14:10 (3.27.0)', '14:40 to 15:10 (3.26.4)'],
        rows: [
          ['Statements per order list request, mean (Hibernate statistics)', 137, 1],
          ['order_items statements per second, all pods', 5446, 6],
          ['p50 latency of the order list endpoint', '74 ms', '23 ms'],
          ['p99 latency of the order list endpoint', '1,930 ms', '330 ms'],
          ['PostgreSQL CPU (2 vCPU)', '64%', '28%'],
          ['Connection hold time of one order list request, mean', '180 ms', '23 ms'],
          ['Order rows showing item count and first product name', 'all', 'none'],
        ],
      },
    },
    {
      category: 'traces',
      caption: 'Order list endpoint and database in the half hour after `default_batch_fetch_size=100` reached every pod, beside the hour before. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'after-batch-fetch',
        kind: 'table',
        title: 'After setting hibernate.default_batch_fetch_size=100 (14:40 to 15:10)',
        columns: ['Metric', '13:10 to 14:10', '14:40 to 15:10'],
        rows: [
          ['Statements per order list request, mean (Hibernate statistics)', 137, 3.0],
          ['Statements for merchant 7731 (412 open orders)', 413, 6],
          ['Statements against order_items per second, all pods', 5446, 87],
          ['Shape of the items statement', 'where order_id=?', 'where order_id = any (?)'],
          ['p50 latency of the order list endpoint', '74 ms', '26 ms'],
          ['p99 latency of the order list endpoint', '1,930 ms', '370 ms'],
          ['PostgreSQL CPU (2 vCPU)', '64%', '31%'],
          ['Connection hold time of one order list request, mean', '180 ms', '28 ms'],
        ],
      },
    },
    {
      category: 'resources',
      caption: 'Order list endpoint and database in the half hour after the resize to 4 vCPUs, beside the hour before. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'after-scale-db',
        kind: 'table',
        title: 'After resizing PostgreSQL to 4 vCPUs (14:40 to 15:10)',
        columns: ['Metric', '13:10 to 14:10 (2 vCPU)', '14:40 to 15:10 (4 vCPU)'],
        rows: [
          ['PostgreSQL CPU', '64% of 2 vCPU', '32% of 4 vCPU'],
          ['Mean execution time of the order_items statement', '0.05 ms', '0.04 ms'],
          ['Statements per order list request, mean', 137, 137],
          ['p50 latency of the order list endpoint', '74 ms', '74 ms'],
          ['p99 latency of the order list endpoint', '1,930 ms', '1,920 ms'],
          ['Connection errors during the failover', 'none', '38 s'],
        ],
      },
    },
  ],

  initialEvidence: ['latency-series', 'cpu-series'],
  budgetMinutes: 30,

  steps: [
    {
      id: 'trace',
      label: 'Open a distributed trace of one slow order list request',
      costMinutes: 3,
      reveals: ['trace-orders'],
      value: 'key',
      kind: 'traces',
      rationale: 'The fastest way to see where the time goes. The shape is unmistakable: one query for the orders followed by hundreds of one-millisecond queries against `order_items`, executed one after another on the same connection. No single span is slow.',
    },
    {
      id: 'pg-stat',
      label: 'Compare pg_stat_statements snapshots for the last hour',
      costMinutes: 4,
      reveals: ['pg-stat-statements'],
      value: 'key',
      kind: 'metrics',
      rationale: 'Shows the problem from the database side: a statement with a mean of 0.05 ms that was called 19.6 million times in an hour. Take away the 22,400 calls of the order detail page and what remains is exactly one call per row returned by the parent query (19,584,000 rows). Sorting by mean time, as most people do, would hide it.',
    },
    {
      id: 'sql-log',
      label: 'Switch on Hibernate SQL logging and session statistics on one pod and capture one request',
      costMinutes: 5,
      reveals: ['sql-log'],
      value: 'supporting',
      kind: 'logs',
      rationale: 'Confirms the statement count per request from inside the application: 413 JDBC statements in one session for a response of 412 orders. Useful when no tracing is available, and it gives the number you will later assert on in a test.',
    },
    {
      id: 'read-code',
      label: 'Read the entity mapping, the query service and the DTO mapper changed in 3.27.0',
      costMinutes: 6,
      reveals: ['orders-code'],
      value: 'supporting',
      kind: 'other',
      rationale: 'Explains the mechanism: the repository method loads only `Order` rows, and the mapper then calls `getItems()` on each one, which initialises a lazy collection with its own select. You need this to choose the fix, but the trace already told you what to look for.',
    },
    {
      id: 'deploys',
      label: 'Review the change history of the last two weeks',
      costMinutes: 2,
      reveals: ['deploy-history'],
      value: 'supporting',
      kind: 'deploys',
      rationale: 'Cheap, and it explains the step in the latency graph six days ago. It does not explain by itself why the alert fired only today; for that you need to see that the cost is proportional to the number of rows.',
    },
    {
      id: 'latency-by-size',
      label: 'Break the endpoint latency down by number of orders in the response, before and after 3.27.0',
      costMinutes: 4,
      reveals: ['latency-by-rows'],
      value: 'supporting',
      kind: 'metrics',
      rationale: 'Turns "it got slower" into "it now costs about 1.15 ms per order returned". That linear relationship is what separates a per-row query from a general slowdown, and it explains why the largest merchants complained first.',
    },
    {
      id: 'explain',
      label: 'Run EXPLAIN ANALYZE on the statements behind the endpoint to look for a missing index',
      costMinutes: 5,
      reveals: ['explain-plans'],
      value: 'low',
      kind: 'query-plan',
      rationale: 'A reasonable reflex when a query endpoint is slow, but both plans are index scans that finish in 0.04 ms and 1.5 ms. The plans are fine; the number of executions is the problem, and an execution plan cannot show that.',
    },
    {
      id: 'pool',
      label: 'Inspect HikariCP pool metrics for the service',
      costMinutes: 3,
      reveals: ['app-metrics'],
      value: 'low',
      kind: 'pools',
      rationale: 'The pool is busier because every request holds its connection more than ten times longer, but it is not exhausted: at most 9 of 20 connections per pod were in use, no thread ever waited, and acquisition p99 is 0.4 ms. The one useful number in this table is the statements per request, and the trace gives you that sooner.',
    },
    {
      id: 'scale-db',
      label: 'Accept the platform team\'s offer: resize PostgreSQL from 2 to 4 vCPUs and watch the latency',
      costMinutes: 10,
      reveals: [],
      value: 'misleading',
      kind: 'other',
      rationale: 'Database CPU would fall and the latency would not move, because each request still waits for hundreds of sequential network round trips. It costs a failover, a third of the budget, and leaves you with a more expensive database and the same alert.',
    },
  ],

  hypotheses: [
    {
      id: 'n-plus-one',
      statement:
        'Since 3.27.0 the DTO mapper reads a lazy collection on every order, so each request runs one query for the orders plus one query per order returned.',
      verdict: 'root',
      why: 'The trace shows one `SELECT orders` followed by 412 `SELECT order_items` for a response of 412 orders. Hibernate reports 413 statements in the session. In pg_stat_statements the `order_items` select ran 19,606,400 times in an hour; less the 22,400 calls of the order detail page, that is 19,584,000, exactly the number of rows the parent query returned. The mapper lines added in 3.27.0 call `o.getItems()` on a `FetchType.LAZY` association.',
    },
    {
      id: 'volume-growth',
      statement: 'The seasonal campaign increased the number of open orders per merchant.',
      verdict: 'contributing',
      why: 'True, and it is why the alert fired today rather than last Thursday: average orders per response went from 71 to 136. On 3.26.4 the same growth would have been nearly invisible, because the cost per additional order was a few microseconds of an index scan rather than a network round trip.',
    },
    {
      id: 'missing-index',
      statement: 'The `order_items` table has no usable index on `order_id`, so each lookup is slow.',
      verdict: 'wrong',
      why: 'The plan is an index scan on `order_items_order_id_idx` with an execution time of 0.041 ms, and the mean in pg_stat_statements is 0.05 ms. There is nothing left for an index to improve.',
    },
    {
      id: 'db-undersized',
      statement: 'The 2-vCPU database is too small for campaign traffic and queries are queueing for CPU.',
      verdict: 'wrong',
      why: 'CPU is at 64%, not saturated, and statement execution times are unchanged (0.05 ms and 3.1 ms). The extra CPU is the cost of parsing and answering about 5,400 additional trivial queries per second from one statement. Request latency is dominated by round trips, which more CPU does not shorten.',
    },
    {
      id: 'pool-too-small',
      statement: 'The HikariCP pool of 20 connections is too small, so requests wait for a connection.',
      verdict: 'wrong',
      why: 'The trace shows 0.2 ms to obtain a connection, the p99 across the hour is 0.4 ms, no thread waited for a connection, and at most 9 of a pod\'s 20 connections were in use. Connections are held longer (180 ms mean instead of 14 ms) as a consequence of the extra queries; the pool is a victim, not the cause.',
    },
    {
      id: 'parent-query-slow',
      statement: 'The query that loads the orders has degraded as the `orders` table grew.',
      verdict: 'wrong',
      why: 'It takes 9 ms of a 512 ms request in the trace, uses the composite index, and has a mean of 3.1 ms in pg_stat_statements.',
    },
    {
      id: 'flush-dirty-checking',
      statement: 'The persistence context fills with hundreds of managed entities, and dirty checking at flush is what makes the request slow.',
      verdict: 'wrong',
      why: 'The session metrics report 0 flushes, as expected in a `readOnly = true` transaction, and 479 ms of the request is spent executing 413 statements. The persistence context matters in another way: it holds each loaded `Order` with an uninitialised `items` collection, and the first access to each collection sends its own select. Batch fetching uses the same context to initialise up to N pending collections at once.',
    },
  ],

  mitigations: [
    {
      id: 'rollback',
      text: 'Roll back merchant-portal-api to 3.26.4 after confirming the dashboard tolerates the two missing fields',
      effect: 'resolves',
      why: 'Removes the per-row queries. Latency and database CPU return to the values of two weeks ago within one rolling deployment. The dashboard loses the item count and product name until the proper fix ships, which needs a quick check with the front-end team.',
      consequence:
        'The rolling deployment of 3.26.4 completes at about 14:35. Statements per request fall to 1, the `order_items` statement drops to the few calls per second of the order detail page, p99 falls to about 330 ms and database CPU to about 28%. Dashboard rows show no item count or first product name until a fixed release ships.',
      evidence: ['after-rollback'],
    },
    {
      id: 'batch-fetch',
      text: 'Set `spring.jpa.properties.hibernate.default_batch_fetch_size=100` through configuration and restart',
      effect: 'reduces',
      why: 'Hibernate then initialises up to 100 pending lazy collections with one `where order_id = any(?)` query, so a response of 412 orders needs 1 + 5 statements instead of 413. It keeps the feature and needs no code change, but it changes fetching behaviour globally, so check a canary pod first.',
      consequence:
        'After the configuration change and a rolling restart, a response of 412 orders costs 6 statements and the mean falls to about 3 per request. The one-per-order selects are replaced by `… where order_id = any (?)` statements, each loading the items of up to 100 orders. p99 falls to about 370 ms and database CPU to about 31%, and the dashboard keeps its new fields. The number of statements still grows with the size of the response, one per 100 orders.',
      evidence: ['after-batch-fetch'],
    },
    {
      id: 'scale-db',
      text: 'Resize the PostgreSQL instance from 2 to 4 vCPUs',
      effect: 'neutral',
      why: 'Lowers the CPU graph and leaves request latency where it is. The time is spent in sequential round trips of about 1.15 ms each, not in waiting for database CPU.',
      consequence:
        'The resize needs a failover, which shows as about 38 s of connection errors. Afterwards database CPU reads about 32% of the larger instance, the `order_items` statement executes in 0.04 ms instead of 0.05 ms, and the order list p99 stays around 1.9 s.',
      evidence: ['after-scale-db'],
    },
    {
      id: 'bigger-pool',
      text: 'Raise HikariCP maximum-pool-size from 20 to 100 on every pod',
      effect: 'harmful',
      why: 'Six pods × 100 is three times the server\'s `max_connections = 200`, so pods start failing to open connections. Requests were not waiting for connections in the first place.',
      consequence:
        'Each pod that restarts with the new setting tries to open up to 100 connections, because `minimum-idle` defaults to the maximum pool size. Once the server reaches `max_connections = 200`, further connection attempts are refused with SQLSTATE 53300 (too_many_connections), the pods that started last fail their readiness checks, and latency on the pods that did get connections does not change.',
    },
    {
      id: 'add-index',
      text: 'Create an additional index on `order_items`',
      effect: 'neutral',
      why: 'The lookup already uses an index and takes 0.04 ms. Another index only adds write cost to every order insert during a campaign.',
      consequence:
        'Built with `CREATE INDEX CONCURRENTLY`, the index takes several minutes on the large `order_items` table and then adds work to every item insert. The planner keeps using `order_items_order_id_idx`; statements per request, latency and database CPU do not change.',
    },
    {
      id: 'restart',
      text: 'Restart the merchant-portal-api pods',
      effect: 'neutral',
      why: 'Nothing is leaking or stuck. The pods run the same mapper after the restart and issue the same queries.',
      consequence:
        'The pods restart one by one with a brief loss of capacity. Within a minute of each restart, traces of the order list again show one select for the orders followed by one select per order.',
    },
  ],

  fixes: [
    {
      id: 'fetch-in-query',
      text: 'Load what the DTO needs with a fixed number of queries that also page correctly: a DTO projection with `count(i)` and the first product name, or a page of order ids followed by a `join fetch` of the items for those ids (batch fetching also works)',
      quality: 'root',
      why: 'The list then costs a constant number of statements regardless of how many orders are returned, and a page size, when it comes, still limits the rows read. A projection is the better fit here because the dashboard needs two scalar values per order, not the item entities. Where entities are needed, page the order ids first and fetch the items of those ids with `join fetch`; never put the page limit on the collection fetch itself.',
    },
    {
      id: 'query-count-test',
      text: 'Add integration tests that assert the number of SQL statements for list endpoints, with a data set of more than one row',
      quality: 'defense',
      why: 'This class of regression is invisible to functional tests and to tests with a single row. Asserting on Hibernate\'s `Statistics.getPrepareStatementCount()` (or a datasource proxy) with, say, 50 orders fails the build the moment a mapper touches a lazy association.',
    },
    {
      id: 'paginate',
      text: 'Paginate the endpoint with a capped page size',
      quality: 'defense',
      why: 'An endpoint that returns "all rows" has a cost that grows with the customer\'s success. Pagination bounds both the per-row query damage and the payload size. It does not remove the N+1 by itself: a page of 100 would still run 101 statements.',
    },
    {
      id: 'observe-statements',
      text: 'Export statements per request and alert on calls-per-hour changes in pg_stat_statements after each release',
      quality: 'defense',
      why: 'The regression was live for six days before anyone was paged. A release-over-release comparison of call counts, or a per-endpoint statements histogram, would have flagged a jump from 1 to 70+ statements per request on the first day.',
    },
    {
      id: 'cache-and-scale',
      text: 'Keep the code as it is, enable the second-level cache for order items and move to a larger database instance',
      quality: 'cosmetic',
      why: 'A collection cache trades the round trips for cache lookups and invalidation complexity on a write-heavy entity, and a larger instance only absorbs the CPU. The request still does work proportional to the number of rows for information one query can return.',
    },
    {
      id: 'paginate-join-fetch',
      text: 'Add `Pageable` to the existing repository method and put `join fetch o.items` (or an `@EntityGraph` on `items`) on that same paged query',
      quality: 'cosmetic',
      why: 'The round trips disappear, but it is worse than the root fix in one exact way. A fetch join on a collection returns one row per item, so Hibernate cannot put the page limit into the SQL. With a page size on a collection fetch, Hibernate logs HHH90003004 ("firstResult/maxResults specified with collection fetch; applying in memory"), loads every matching order with all its items, and cuts the page out in memory. The endpoint\'s paging then no longer bounds the rows read or the heap used: a page of 50 for a merchant with 2,000 open orders still reads about 6,200 rows. Page the order ids first and fetch the items for those ids, or use the projection.',
    },
    {
      id: 'eager',
      text: 'Change the `items` association to `FetchType.EAGER`',
      quality: 'harmful',
      why: 'For a query that does not fetch the collection explicitly, Hibernate loads an EAGER collection with a secondary select per owner, so the endpoint keeps its N+1. In addition every other use case that loads an `Order` now pays for the items whether it needs them or not, and the mapping can no longer be overridden to lazy per query.',
    },
  ],

  notesRubric: [
    { id: 'mechanism', text: 'States the mechanism: one query for the parent rows plus one lazy-collection query per row, triggered by the DTO mapper', weight: 3, level: 'must' },
    { id: 'evidence', text: 'Cites statement counts (413 in one session, 19.6 million calls per hour equal to the parent query\'s row count) rather than only "queries are slow"', weight: 2, level: 'must' },
    { id: 'fast-queries', text: 'Explains why every individual query is fast while the request is slow and database CPU rises (round trips and per-statement overhead)', weight: 2, level: 'senior' },
    { id: 'trigger-vs-cause', text: 'Separates the campaign-driven growth in rows (trigger for the alert) from the release that made cost proportional to rows (cause)', weight: 2, level: 'senior' },
    { id: 'rules-out', text: 'Rules out index, pool and database size with specific numbers', weight: 1, level: 'senior' },
    { id: 'detection-gap', text: 'Notes the six-day detection gap and proposes a statement-count guard in tests or monitoring', weight: 1, level: 'staff' },
  ],

  debrief: {
    narrative:
      'Version 3.27.0 added two fields to the order summary: the number of items and the name of the first product. The mapper obtains them from `order.getItems()`, a `@OneToMany` association mapped as lazy. The repository method loads only the orders, so the first access to each order\'s collection makes Hibernate run `select … from order_items where order_id=?`. A response with N orders therefore costs N + 1 statements.\n\nEach of those statements is as cheap as a query can be: an index scan of 0.04 ms. What the request pays for is the round trip, about 1.15 ms per statement, executed strictly one after another. At 71 orders per response that added roughly 80 ms on average and went unnoticed for days, although p99 had already jumped from 240 ms to about one second. When the campaign pushed the average to 136 orders, and the largest merchants to around 1,500, p99 crossed the 1.5 s threshold.\n\nOn the database the same thing appears as a statement with a negligible mean time and 19.6 million calls per hour, about 5,400 per second. That is where the extra CPU went. Nothing about the database was wrong: no missing index, no lock waits, no saturation. Resizing it or enlarging the pool would have treated a consequence.',
    idealPath: ['deploys', 'trace', 'pg-stat', 'read-code'],
    prevention:
      '- Decide the fetch plan per use case, in the query: DTO projections for read models, entity graphs or `join fetch` when entities are really needed. Keep associations lazy by default.\n- Treat mapping code as query code. A getter on an entity inside a loop or a stream is a potential statement per element; review it as such.\n- Assert statement counts in integration tests of list endpoints, using more than one parent row.\n- Set `hibernate.default_batch_fetch_size` as a safety net so that a missed association degrades to a few statements rather than thousands.\n- Do not expose unbounded lists. Paginate, and monitor statements per request and pg_stat_statements call counts release over release.',
    interviewAngle:
      'This is the most common Hibernate performance question, so interviewers look past the definition. Strong answers recognise the signature from two sides ("hundreds of identical short spans in one trace" and "a cheap statement with an enormous call count whose calls equal the parent\'s rows"), explain why index, pool and instance size are the wrong levers, and compare the fixes: projection versus `join fetch` versus entity graph versus batch fetching, including the pagination pitfall of collection fetch joins and why `EAGER` does not help. Senior candidates also talk about how the regression survived review and testing for six days.',
  },

  references: [
    { title: 'Hibernate ORM 6.4 User Guide: Fetching', url: 'https://docs.jboss.org/hibernate/orm/6.4/userguide/html_single/Hibernate_User_Guide.html#fetching', kind: 'official' },
    { title: 'PostgreSQL documentation: pg_stat_statements', url: 'https://www.postgresql.org/docs/current/pgstatstatements.html', kind: 'official' },
    { title: 'Vlad Mihalcea, High-Performance Java Persistence', kind: 'book', locator: 'Part II, chapter "Fetching": the N+1 query problem, DTO projections, batch fetching' },
  ],
  lab: {
    startingHypotheses: [
      'The database is undersized for campaign traffic and queries are queueing for CPU.',
      'A query lost its index, or its plan changed as the orders table grew.',
      'The connection pool is too small, so requests wait for a connection.',
      'Release 3.27.0 changed how many queries one request runs.',
      'The largest merchants simply have more data, and the endpoint has always scaled with response size.',
    ],
    misleading: [
      {
        exhibit: 'cpu-series',
        explanation:
          'Database CPU has more than doubled in a week and keeps climbing, and the platform team reads it as an undersized instance. The rise is explainable: the instance executes about 5,400 extra trivial statements per second. Execution times are unchanged (0.05 ms and 3.1 ms) and CPU is at 64%, not saturated. CPU follows the statement count and does not cause the latency, so a larger instance lowers the graph and leaves p99 where it is.',
      },
      {
        exhibit: 'app-metrics',
        explanation:
          'Active connections have doubled and the connection hold time has grown more than tenfold, which invites "the pool is too small". The pool never ran out: at most 9 of 20 connections per pod were in use, no thread waited, and acquisition p99 is 0.4 ms. The longer hold time is the N+1 seen from the pool.',
      },
    ],
    recovery: {
      signals:
        'Statements per request on the order list endpoint (Hibernate statistics, or spans per trace) should fall from about 137 to a small constant, and the `order_items` call rate in pg_stat_statements from about 5,400 per second to tens per second. Check p99 per response-size bucket, not only overall. After batch fetching, the largest bucket still issues about 14 batch selects, so it recovers least. Database CPU should return to the high 20s or low 30s. Keep watching through the evening peak and the rest of the campaign, because open orders keep growing. If the mitigation was batch fetching, confirm the dashboard still shows the item count and first product name.',
      rootCause:
        'Neither immediate mitigation removes the cause. Rolling back removes the feature together with the per-row queries. Batch fetching keeps the lazy access and turns 1 + N statements into 1 + ceil(N / 100): it still grows with the merchant\'s size, and every other query inherits the global setting. The cause is removed when the list query states its own fetch plan. A DTO projection that returns the item count and first product name per order fits best, because the dashboard needs two scalars; a fetch join or entity graph fits when entities are really needed. If the endpoint is paginated later, a collection fetch join must not carry the page limit (HHH90003004, pagination in memory): page the order ids first, or keep the projection. A statement-count test with realistic cardinality guards the result.',
    },
    rubric: {
      evidence: [
        {
          id: 'ev-statement-count',
          text: 'Measures statements per request (spans in a trace, Hibernate statistics or a datasource proxy) instead of inferring the cause from latency',
          weight: 3,
          level: 'must',
        },
        {
          id: 'ev-calls-vs-rows',
          text: 'Relates the order_items call count in pg_stat_statements to the rows returned by the parent query, after taking out the order detail page',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'ev-size-bucket',
          text: 'Uses latency by response size to show a cost proportional to the orders returned',
          weight: 2,
          level: 'senior',
        },
      ],
      reasoning: [
        {
          id: 're-lazy-mechanism',
          text: 'Explains that the mapper touches a lazy collection of each managed Order in the persistence context, and that each first access sends its own select',
          weight: 3,
          level: 'must',
        },
        {
          id: 're-round-trips',
          text: 'Explains why fast statements, healthy plans and an unsaturated pool still add up to a slow request: sequential round trips',
          weight: 2,
          level: 'must',
        },
        {
          id: 're-fix-tradeoffs',
          text: 'Compares DTO projection, fetch join or entity graph, and batch fetching, including in-memory pagination with a collection fetch join',
          weight: 2,
          level: 'senior',
        },
      ],
      recovery: [
        {
          id: 'rc-verify-by-bucket',
          text: 'Verifies recovery with statements per request and with latency of the largest responses, not only overall p99',
          weight: 3,
          level: 'must',
        },
        {
          id: 'rc-mitigation-limits',
          text: 'States what the mitigation leaves in place: missing dashboard fields after a rollback, or a global setting and 1 + N/100 statements after batch fetching',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'rc-no-resize',
          text: 'Declines the database resize and the larger pool with numbers, and does not spend a failover on them',
          weight: 1,
          level: 'senior',
        },
      ],
    },
    postmortem: {
      contributing:
        '- A mapper change made a read endpoint touch a lazy collection for every row, and review did not treat mapping code as query code.\n- The endpoint returns every open order of a merchant, so its cost grows with the customer\'s data instead of a page size.\n- Tests used one order per merchant, where 1 + N is 2 statements and invisible.\n- The seasonal campaign roughly doubled the orders per response, which turned a latent regression into an SLO breach six days after the release.\n- The visible symptom, rising database CPU, invited a resize instead of a look at statement counts.',
      detection:
        'The regression shipped on Thursday 12 November and paged on Wednesday 18 November. On the day of the release p99 jumped from about 240 ms to about 1 s, below the 1.5 s threshold, and nothing compared statements per request or pg_stat_statements call counts across releases. A per-endpoint statement histogram, or a release-over-release diff of call counts, would have shown the jump from 1 to about 70 statements per request on the first day.',
      actions:
        '- Replace the entity load with a DTO projection for the dashboard list and keep `items` lazy.\n- Add a statement-count integration test for list endpoints with realistic cardinality (for example 50 orders with several items each), with a fixed budget as in the rest-api project\'s QueryCountTest.\n- Set `hibernate.default_batch_fetch_size` as a safety net, and `hibernate.query.fail_on_pagination_over_collection_fetch=true` so that in-memory pagination fails in tests.\n- Paginate the endpoint with a capped page size.\n- Export statements per request and alert on release-over-release changes in call counts.',
    },
  },
  review: {
    status: 'reviewed',
    method: 'docs',
    on: '2026-12-12',
    by: 'second-model',
    checks: ['claims', 'references'],
    fingerprint: 'eae39ce41e2f0c76',
    limitations:
      'Enrichment (P7B.3) reviewed by an independent model against Hibernate 6.6 docs and source, the HikariCP README and PostgreSQL docs; consistency script rerun and key figures recomputed; findings applied and re-reviewed. Exhibits are synthetic but consistent unless labelled observed. No human review.',
  },
})
