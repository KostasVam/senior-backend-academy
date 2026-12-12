import { code, defineIncident } from '@/content/define'

/**
 * Part 7B (P7B.5, Wave 2): a deploy-time migration queues for ACCESS EXCLUSIVE behind a long
 * reporting transaction, and every later query on the table queues behind the migration.
 * Mechanism observed on PostgreSQL 17.2 in Part 7.0 (docs/verification/part7/lockqueue.sh,
 * migration-lock-queue.md) and extended in Part 7B (docs/verification/part7b/incidents/
 * migration-lock-queue/lockqueue_7b.sh: cancel, terminate, metadata-only ADD COLUMN, a removed
 * client, transaction_timeout). Production-scale numbers come from
 * docs/verification/part7b/incidents/incident-migration-lock-queue-consistency.py.
 * Study links: lesson databases-online-schema-migration, question databases-migrations-008.
 */
export default defineIncident({
  id: 'incident-migration-lock-queue',
  rev: 1,
  title: 'Nobody can check out at lunchtime peak, minutes after a routine deploy started',
  module: 'databases',
  subtopic: 'migrations',
  difficulty: 'advanced',
  tags: ['lock-queue', 'schema-migration', 'postgresql', 'connection-pool', 'deploy', 'incident-leadership'],

  alert:
    '**PagerDuty, 14:05 UTC (SEV-1 by rule):** completed checkouts are below 50% of forecast for 2 minutes; the current value is 0 per second against a forecast of 2.5. `edge-gateway` returns 503 and 504 on `POST /checkout` and on `/orders/*`. The courier app reports that delivery status updates fail. Browsing and search look normal.',

  context: {
    summary:
      "The company in this exercise is a fictional online grocery marketplace. Customers fill a basket from 1,240 partner stores and check out; couriers update deliveries in an app. Saturday lunchtime is the weekly peak.\n\n- `checkout-service` (Spring Boot 3, Java 21, 12 pods) places orders. Each pod has a HikariCP pool of 10 connections with `connectionTimeout` 5 s. Flyway runs the database migrations **when a pod starts**, before the pod reports ready.\n- `fulfilment-service` (6 pods, pools of 8) serves order status to customers and the courier app. `catalog-service` (8 pods, pools of 10) serves browsing and search and never touches `orders`.\n- `orders-db` is PostgreSQL 17 (16 vCPU, `max_connections` 300 with 3 reserved for superusers), a primary and one streaming replica. The `orders` table holds 184 million rows.\n- `settlement-export` runs every day at 13:30 on the primary. It computes yesterday's payouts to partner stores in one `REPEATABLE READ` transaction, so that every figure comes from the same snapshot, and uploads the file to the payment provider.\n- Deploys roll one pod at a time (`maxSurge` 1, `maxUnavailable` 0). `edge-gateway` gives up on a request after 20 s.",
    graph: {
      nodes: [
        { id: 'client', kind: 'client', label: 'Customers (web, app)', pos: [0, 120] },
        { id: 'courier', kind: 'client', label: 'Courier app', pos: [0, 260] },
        { id: 'gw', kind: 'api-gateway', label: 'edge-gateway', pos: [200, 180] },
        { id: 'catalog', kind: 'service', label: 'catalog-service', instances: 8, pos: [420, 40] },
        { id: 'checkout', kind: 'service', label: 'checkout-service', instances: 12, pos: [420, 160] },
        { id: 'fulfil', kind: 'service', label: 'fulfilment-service', instances: 6, pos: [420, 280] },
        { id: 'db', kind: 'sql-db', label: 'orders-db primary (PostgreSQL 17)', pos: [680, 160] },
        { id: 'replica', kind: 'replica', label: 'orders-db replica', pos: [900, 160] },
        { id: 'settle', kind: 'worker', label: 'settlement-export (13:30 daily)', pos: [680, 300] },
        { id: 'psp', kind: 'external', label: 'Payment provider (payouts)', pos: [900, 300] },
        { id: 'mon', kind: 'monitoring', label: 'Prometheus, logs, traces', pos: [680, 20] },
      ],
      edges: [
        { id: 'e1', from: 'client', to: 'gw', kind: 'sync' },
        { id: 'e2', from: 'courier', to: 'gw', kind: 'sync' },
        { id: 'e3', from: 'gw', to: 'catalog', kind: 'sync', label: 'browse, search' },
        { id: 'e4', from: 'gw', to: 'checkout', kind: 'sync', label: 'checkout' },
        { id: 'e5', from: 'gw', to: 'fulfil', kind: 'sync', label: 'order status' },
        { id: 'e6', from: 'checkout', to: 'db', kind: 'sync', label: 'HikariCP, Flyway at startup' },
        { id: 'e7', from: 'fulfil', to: 'db', kind: 'sync' },
        { id: 'e8', from: 'catalog', to: 'db', kind: 'sync', label: 'products only' },
        { id: 'e9', from: 'db', to: 'replica', kind: 'replication' },
        { id: 'e10', from: 'settle', to: 'db', kind: 'sync', label: 'one long transaction' },
        { id: 'e11', from: 'settle', to: 'psp', kind: 'sync', label: 'payout file' },
        { id: 'e12', from: 'mon', to: 'db', kind: 'observes' },
      ],
    },
  },

  timeline: [
    { at: '13:31', text: 'settlement-export starts its daily run on the primary (13:31:07).' },
    { at: '14:02', text: 'Deploy of checkout-service 7.4.0 starts at 14:02:10: one new pod, then the rest.' },
    { at: '14:03', text: 'Completed checkouts drop to zero. Courier status updates start failing.' },
    { at: '14:05', text: 'SEV-1 page for checkout. Browsing and search are unaffected.' },
    { at: '14:07', text: 'Incident declared. In the channel: "7.4.0 must be slow, roll it back."' },
    { at: '14:08', text: 'The incident commander asks for a diagnosis and a mitigation before rolling anything back.' },
  ],

  evidence: [
    {
      category: 'resources',
      caption:
        'Checkout results at the gateway, 13:50 to 14:12. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'checkout-dashboard',
        kind: 'series',
        title: 'POST /checkout: completed and failed per second',
        xLabel: 'minutes after 13:50',
        unit: 'requests per second',
        measure: 'rate',
        description:
          'Gateway responses for `POST /checkout`, 30-second rate. "Failed" counts 503 and 504 responses, including customers retrying.',
        series: [
          {
            name: 'completed',
            points: [
              [0, 2.4],
              [4, 2.5],
              [8, 2.6],
              [12, 2.5],
              [12.5, 2.5],
              [13, 0],
              [16, 0],
              [20, 0],
              [22, 0],
            ],
          },
          {
            name: 'failed',
            points: [
              [0, 0.03],
              [4, 0.02],
              [8, 0.03],
              [12, 0.03],
              [12.5, 0.03],
              [13, 4.25],
              [16, 4.25],
              [20, 4.25],
              [22, 4.25],
            ],
          },
        ],
        markers: [
          { x: 12.17, label: 'deploy checkout-service 7.4.0 starts', kind: 'deploy' },
          { x: 15, label: 'SEV-1 page', kind: 'alert' },
        ],
      },
    },
    {
      category: 'resources',
      caption:
        'Status of the components involved, at 14:09. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'status-1409',
        kind: 'table',
        title: 'Status at 14:09',
        columns: ['Component', 'State at 14:09', 'Normal at this hour'],
        rows: [
          ['Browsing and search (catalog-service)', 'p99 140 ms, 0.1% errors', 'same'],
          ['Completed checkouts', '0 per second since 14:03', '2.4 to 2.6 per second'],
          ['Courier status updates (fulfilment-service)', 'failing since 14:03', 'under 0.1% errors'],
          ['checkout-service pods', '12 Running and Ready on 7.3.2; 1 Running, not Ready, on 7.4.0', '12 Ready'],
          ['orders-db primary CPU', '6% of 16 vCPU', '30 to 40%'],
          ['orders-db connections', '256 of 297 non-superuser slots', '240 to 260'],
          ['orders-db replica lag', '0.2 s', 'below 1 s'],
          ['orders-db server log', 'no errors since 06:00; log_lock_waits is off', 'no errors'],
          [
            'Deploy checkout-service 7.4.0',
            'in progress since 14:02:10, 1 of 12 pods updated',
            'about 6 minutes in total',
          ],
        ],
      },
    },
    {
      category: 'resources',
      caption:
        'Checkout impact from the gateway and order metrics, 14:02:44 to 14:12:00. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'checkout-impact',
        kind: 'table',
        title: 'Checkout impact at 14:12',
        columns: ['Measure', 'Value'],
        rows: [
          ['Last completed checkout', '14:02:44'],
          ['Minutes without a completed checkout at 14:12:00', 9.3],
          ['Checkout sessions that failed (distinct baskets)', 1390],
          ['Failed checkout requests, retries included', 2363],
          ['Checkouts expected per minute at this hour (forecast)', 150],
          ['Average basket', 'EUR 64.80'],
          ['Value of the failed checkout sessions', 'EUR 90,072'],
          ['Failed courier status updates', 5004],
          ['Partner stores with no new order since 14:03', '1,240 of 1,240'],
          ['Payments taken for failed checkouts', '0 (the order row is written before payment is authorized)'],
        ],
        caption: 'A checkout session is one basket; a customer who retries is counted once as a session.',
      },
    },
    {
      category: 'logs',
      caption:
        'checkout-service log of one 7.3.2 pod and edge-gateway lines for the same requests (excerpt). Exhibit data: synthetic but consistent; the HikariCP message has the form used by the Hikari incident of this lab.',
      exhibit: {
        id: 'checkout-log',
        kind: 'logs',
        source: 'application',
        title: 'checkout-service pod checkout-6d8b5-x2k7p and edge-gateway, 14:02 to 14:09',
        entries: [
          {
            at: '14:02:40.118',
            service: 'checkout-service',
            level: 'INFO',
            message: 'order placed id=88412907 basket=6 items total=EUR 58.20',
          },
          {
            at: '14:02:52.304',
            service: 'checkout-service',
            level: 'ERROR',
            message:
              'HikariPool-1 - Connection is not available, request timed out after 5000ms (total=10, active=10, idle=0, waiting=17)',
            attrs: { endpoint: 'POST /checkout' },
            detail:
              'java.sql.SQLTransientConnectionException: HikariPool-1 - Connection is not available, request timed out after 5000ms (total=10, active=10, idle=0, waiting=17)\n\tat com.zaxxer.hikari.pool.HikariPool.createTimeoutException(HikariPool.java)\n\tat com.zaxxer.hikari.pool.HikariPool.getConnection(HikariPool.java)',
          },
          {
            at: '14:03:04.551',
            service: 'edge-gateway',
            level: 'WARN',
            message: 'upstream timeout after 20000 ms: POST /checkout -> checkout-6d8b5-x2k7p, responding 504',
          },
          {
            at: '14:05:31.870',
            service: 'checkout-service',
            level: 'ERROR',
            message:
              'HikariPool-1 - Connection is not available, request timed out after 5000ms (total=10, active=10, idle=0, waiting=17)',
            attrs: { endpoint: 'GET /orders/{id}' },
          },
          {
            at: '14:09:12.006',
            service: 'checkout-service',
            level: 'ERROR',
            message:
              'HikariPool-1 - Connection is not available, request timed out after 5000ms (total=10, active=10, idle=0, waiting=17)',
            attrs: { endpoint: 'POST /checkout' },
          },
        ],
      },
    },
    {
      category: 'resources',
      caption:
        'HikariCP gauges of one checkout-service pod, 13:50 to 14:12. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'hikari-metrics',
        kind: 'series',
        title: 'checkout-service HikariCP pool, pod checkout-6d8b5-x2k7p',
        xLabel: 'minutes after 13:50',
        unit: 'connections or threads',
        measure: 'gauge',
        description:
          '`hikaricp_connections_active` (connections lent out) and `hikaricp_connections_pending` (threads waiting for a connection), sampled every 15 s. The pool maximum is 10.',
        series: [
          {
            name: 'active',
            points: [
              [0, 1],
              [4, 2],
              [8, 1],
              [12, 2],
              [12.5, 1],
              [13, 10],
              [16, 10],
              [22, 10],
            ],
          },
          {
            name: 'pending',
            points: [
              [0, 0],
              [4, 0],
              [8, 0],
              [12, 0],
              [12.5, 0],
              [13, 17],
              [16, 17],
              [22, 17],
            ],
          },
        ],
        thresholds: [{ y: 10, label: 'maximumPoolSize' }],
        markers: [{ x: 12.17, label: 'deploy 7.4.0 starts', kind: 'deploy' }],
      },
    },
    {
      category: 'db-metrics',
      caption:
        "pg_stat_activity on the orders-db primary at 14:09:40: the two sessions at the head of the chain, then the rest grouped. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident). The Lock/relation waits and the blocked_by pattern are those observed on PostgreSQL 17.2 (see the reproduction exhibit); the run's long transaction waited on Timeout/PgSleep, not on I/O.",
      exhibit: {
        id: 'pg-activity',
        kind: 'table',
        title: 'Sessions on orders-db at 14:09:40',
        command:
          "SELECT pid, application_name, state, wait_event_type, wait_event, xact_start, left(query, 60), pg_blocking_pids(pid) FROM pg_stat_activity WHERE backend_type = 'client backend' (head of the chain), then the same columns grouped with count(*)",
        columns: [
          'pid or count',
          'application_name',
          'state',
          'wait_event_type',
          'wait_event',
          'xact_start',
          'query',
          'blocked_by',
        ],
        rows: [
          [
            'pid 48213',
            'settlement-export',
            'active',
            'IO',
            'DataFileRead',
            '13:31:07',
            'SELECT store_id, sum(amount) FROM payment_captures pc JOIN refunds ...',
            '{}',
          ],
          [
            'pid 51877',
            'checkout-service 7.4.0 (Flyway)',
            'active',
            'Lock',
            'relation',
            '14:02:44',
            "ALTER TABLE orders ADD COLUMN substitution_pref text NOT NULL DEFAULT 'allow'",
            '{48213}',
          ],
          [
            120,
            'checkout-service',
            'active',
            'Lock',
            'relation',
            '14:02:44 to 14:02:47',
            'INSERT INTO orders ... / SELECT ... FROM orders ...',
            '{51877}',
          ],
          [
            48,
            'fulfilment-service',
            'active',
            'Lock',
            'relation',
            '14:02:44 to 14:02:46',
            'SELECT ... FROM orders ... / UPDATE orders SET status ...',
            '{51877}',
          ],
          [80, 'catalog-service', '6 active, 74 idle', '', '', '', 'SELECT ... FROM products ...', '{}'],
          [6, 'monitoring', '1 active, 5 idle', '', '', '', '', '{}'],
        ],
        caption:
          '256 client sessions in total; 169 of them wait on a relation lock. settlement-export has had its transaction open since 13:31:07; its current statement does not mention orders.',
      },
    },
    {
      category: 'db-metrics',
      caption:
        'pg_locks on the orders table at 14:09:45, grouped by application, mode and granted. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident). The modes are those observed on PostgreSQL 17.2 for the same statements.',
      exhibit: {
        id: 'pg-locks',
        kind: 'table',
        title: 'Locks on orders at 14:09:45',
        command:
          "SELECT a.application_name, l.mode, l.granted, count(*) FROM pg_locks l JOIN pg_stat_activity a USING (pid) WHERE l.relation = 'orders'::regclass GROUP BY 1, 2, 3",
        columns: ['application_name', 'mode', 'granted', 'count'],
        rows: [
          ['settlement-export', 'AccessShareLock', 't', 1],
          ['checkout-service 7.4.0 (Flyway)', 'AccessExclusiveLock', 'f', 1],
          ['checkout-service', 'RowExclusiveLock', 'f', 43],
          ['checkout-service', 'AccessShareLock', 'f', 77],
          ['fulfilment-service', 'AccessShareLock', 'f', 41],
          ['fulfilment-service', 'RowExclusiveLock', 'f', 7],
        ],
      },
    },
    {
      category: 'config',
      caption:
        'The job behind pid 48213, from the scheduler and the finance data team runbook, read at 14:11. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'settlement-job',
        kind: 'table',
        title: 'settlement-export, run of today',
        columns: ['Field', 'Value'],
        rows: [
          ['Owner', 'finance data team (on call: yes)'],
          ['Started', '13:31:07, one REPEATABLE READ transaction for the whole run'],
          ['Order of work', 'reads orders first, then payment_captures and refunds per store'],
          ['Runtime, last 30 runs', '48 to 56 minutes, median 52'],
          ['Progress at 14:11', 'step 3 of 4 (captures and refunds), about 77% by elapsed time'],
          ['Expected end of the transaction', 'about 14:23'],
          ['Output', 'payouts of EUR 2,310,000 to 1,240 partner stores for yesterday'],
          ['Payment provider cutoff for same-day payout', '15:30; upload takes about 4 minutes'],
          ['If ended early', 'nothing is kept; a rerun starts from the beginning'],
          ['Timeouts set for the reporting role', 'none'],
        ],
      },
    },
    {
      category: 'config',
      caption:
        'The migration added in 7.4.0 and the relevant configuration of checkout-service (excerpts). Exhibit data: illustrative.',
      exhibit: {
        id: 'migration-file',
        kind: 'code',
        language: 'yaml',
        title: 'V87__add_substitution_preference.sql, application.yml, deployment.yaml (excerpts)',
        code: code`
          # db/migration/V87__add_substitution_preference.sql  (new in 7.4.0)
          #   ALTER TABLE orders ADD COLUMN substitution_pref text NOT NULL DEFAULT 'allow';
          # Review comment on the pull request: "metadata-only since PG 11, no rewrite, safe to ship any time"

          # application.yml
          spring:
            flyway:
              enabled: true            # migrations run in every pod at startup, before readiness
              # no init-sqls: the migration session has lock_timeout = 0 (wait forever)
            datasource:
              hikari:
                maximum-pool-size: 10
                connection-timeout: 5000

          # deployment.yaml
          strategy: { type: RollingUpdate, rollingUpdate: { maxSurge: 1, maxUnavailable: 0 } }
          startupProbe:
            httpGet: { path: /actuator/health/readiness, port: 8080 }
            periodSeconds: 10
            failureThreshold: 90       # 15 minutes, "migrations can be slow"
        `,
      },
    },
    {
      category: 'kubernetes',
      caption:
        'Kubernetes events of the 7.4.0 pod and its first application log lines, 14:02:10 to 14:09. Exhibit data: illustrative; the Flyway line has the form Flyway prints when it applies a versioned migration.',
      exhibit: {
        id: 'rollout-events',
        kind: 'logs',
        source: 'kubernetes',
        title: 'checkout-service 7.4.0 rollout, pod checkout-7f4c9-qm2xd',
        entries: [
          {
            at: '14:02:10',
            service: 'deployment/checkout-service',
            level: 'INFO',
            message: 'Scaled up replica set checkout-service-7f4c9 to 1',
          },
          {
            at: '14:02:31',
            service: 'checkout-7f4c9-qm2xd',
            level: 'INFO',
            message: 'Started container checkout (image checkout-service:7.4.0)',
          },
          {
            at: '14:02:43.611',
            service: 'checkout-7f4c9-qm2xd',
            level: 'INFO',
            message: 'Successfully validated 87 migrations',
          },
          {
            at: '14:02:44.020',
            service: 'checkout-7f4c9-qm2xd',
            level: 'INFO',
            message: 'Migrating schema "public" to version "87 - add substitution preference"',
          },
          {
            at: '14:03:01',
            service: 'checkout-7f4c9-qm2xd',
            level: 'WARN',
            message: 'Startup probe failed: HTTP probe failed with statuscode: 503',
          },
          {
            at: '14:09:01',
            service: 'checkout-7f4c9-qm2xd',
            level: 'WARN',
            message: 'Startup probe failed: HTTP probe failed with statuscode: 503 (x37 over 6m)',
          },
        ],
      },
    },
    {
      category: 'deploys',
      caption: 'Changes in the last week that touch checkout or orders-db. Exhibit data: illustrative.',
      exhibit: {
        id: 'deploy-history',
        kind: 'deploys',
        title: 'Change history',
        entries: [
          {
            at: '6 days ago',
            service: 'settlement-export',
            version: '3.2.0',
            summary: 'Moved from 06:00 to 13:30 so that payouts reach partner stores the same day',
          },
          {
            at: '2 days ago',
            service: 'catalog-service',
            version: '12.8.1',
            summary: 'Search ranking tweak',
          },
          {
            at: 'today 14:02',
            service: 'checkout-service',
            version: '7.4.0',
            summary: 'Substitution preference per order (Flyway V87 adds orders.substitution_pref); in progress',
          },
        ],
      },
    },
    {
      category: 'traces',
      caption:
        'Requests served by version, 14:00 to 14:09, from gateway access logs. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'version-traffic',
        kind: 'table',
        title: 'checkout-service requests by version',
        columns: ['Version', 'Pods', 'Ready', 'Requests 14:00 to 14:09', 'Share'],
        rows: [
          ['7.3.2', 12, 12, 23328, '100%'],
          ['7.4.0', 1, 0, 0, '0%'],
        ],
        caption: 'A pod that is not Ready receives no traffic from the Service.',
      },
    },
    {
      category: 'db-metrics',
      caption:
        'CPU of the orders-db primary, 13:50 to 14:12. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'db-resources',
        kind: 'series',
        title: 'orders-db primary CPU',
        xLabel: 'minutes after 13:50',
        unit: '% of 16 vCPU',
        measure: 'percentage',
        description: 'Host CPU utilisation of the primary, 1-minute average.',
        series: [
          {
            name: 'CPU',
            points: [
              [0, 33],
              [4, 35],
              [8, 34],
              [12, 34],
              [12.5, 33],
              [13, 7],
              [14, 6],
              [18, 6],
              [22, 6],
            ],
          },
        ],
        markers: [{ x: 12.17, label: 'deploy 7.4.0 starts', kind: 'deploy' }],
      },
    },
    {
      category: 'traces',
      caption:
        'Trace of one POST /checkout on a 7.3.2 pod that obtained a connection at 14:02:44.6. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'trace-checkout',
        kind: 'trace',
        traceId: '6a1f0c93e2b74d58',
        spans: [
          {
            id: 'gw',
            service: 'edge-gateway',
            op: 'POST /checkout',
            startMs: 0,
            durMs: 20000,
            error: true,
            status: 'HTTP 504',
          },
          {
            id: 'co',
            parent: 'gw',
            service: 'checkout-service',
            op: 'CheckoutController.place',
            startMs: 3,
            durMs: 19997,
            error: true,
            status: 'client gave up',
          },
          {
            id: 'conn',
            parent: 'co',
            service: 'checkout-service',
            op: 'HikariPool.getConnection',
            startMs: 5,
            durMs: 1,
          },
          {
            id: 'ins',
            parent: 'co',
            service: 'orders-db',
            op: 'INSERT INTO orders',
            startMs: 7,
            durMs: 19993,
            error: true,
            status: 'unfinished',
          },
        ],
      },
    },
    {
      category: 'db-metrics',
      caption:
        'An engineer runs EXPLAIN ANALYZE of the checkout insert path on the primary at 14:10, then the read part on the replica. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident); the plan is illustrative.',
      exhibit: {
        id: 'explain-attempt',
        kind: 'code',
        language: 'plaintext',
        title: 'EXPLAIN on the primary and on the replica',
        code: code`
          orders-db primary, 14:10:02
          => EXPLAIN (ANALYZE, BUFFERS) SELECT id, status FROM orders WHERE customer_id = 7710342 ORDER BY created_at DESC LIMIT 5;
          (no output for 90 s; cancelled with Ctrl-C at 14:11:32)
          ERROR:  canceling statement due to user request

          orders-db replica, 14:11:40
          => EXPLAIN (ANALYZE, BUFFERS) SELECT id, status FROM orders WHERE customer_id = 7710342 ORDER BY created_at DESC LIMIT 5;
           Limit  (actual time=0.041..0.058 rows=5 loops=1)
             ->  Index Scan using orders_customer_created_idx on orders  (actual time=0.040..0.056 rows=5 loops=1)
                   Index Cond: (customer_id = 7710342)
                   Buffers: shared hit=8
           Planning Time: 0.112 ms
           Execution Time: 0.081 ms
        `,
      },
    },
    {
      category: 'code',
      caption: 'What 7.4.0 changes in the order path (excerpt of the diff). Exhibit data: illustrative.',
      exhibit: {
        id: 'code-diff',
        kind: 'code',
        language: 'java',
        title: 'checkout-service 7.3.2 to 7.4.0 (excerpt)',
        code: code`
          // Order.java
          +    @Column(name = "substitution_pref", nullable = false)
          +    private String substitutionPref = "allow";

          // CheckoutService.java
               Order order = orderRepository.save(Order.from(basket));
          +    order.setSubstitutionPref(preferences.substitutionFor(basket.customerId()));
          +    List<Order> recent = orderRepository.findTop5ByCustomerIdOrderByCreatedAtDesc(basket.customerId());
          +    substitutionHints.learnFrom(recent);
               payments.authorize(order);
        `,
      },
    },
    {
      category: 'code',
      caption:
        "Reproduction on a 1,000-row table: the Part 7.0 run, then the Part 7B run (cancel, terminate, removed client). Exhibit data: observed in local runs on PostgreSQL 17.2 (Docker image postgres:17), docs/verification/part7/migration-lock-queue.md and docs/verification/part7b/incidents/migration-lock-queue/lockqueue_7b.out.txt; excerpts, unedited apart from trimming. Lines starting with ## are editorial headings, not output. The Part 7.0 record gives the reader result of its lock_timeout run only in condensed form, so only its error line and the script's timing line are quoted.",
      exhibit: {
        id: 'repro-observed',
        kind: 'code',
        language: 'plaintext',
        title: 'Lock queue behind a waiting ALTER TABLE, PostgreSQL 17.2 (observed)',
        command: 'bash docs/verification/part7b/incidents/migration-lock-queue/lockqueue_7b.sh',
        code: code`
          ## Part 7.0: session A read orders and sleeps in its transaction; B is the ALTER; C and D read
           pid | application_name | state  | wait_event_type | wait_event |                            query                             | blocked_by
          -----+------------------+--------+-----------------+------------+--------------------------------------------------------------+------------
           108 | psql             | active | Timeout         | PgSleep    | begin; select count(*) from orders; select pg_sleep(25); com | {}
           115 | migration        | active | Lock            | relation   | set application_name='migration'; alter table orders add col | {108}
           122 | reader-1         | active | Lock            | relation   | set application_name='reader-1'; select count(*) from orders | {115}
           129 | reader-2         | active | Lock            | relation   | set application_name='reader-2'; select count(*) from orders | {115}

          ## Part 7.0, the same with lock_timeout = '2s' on the migration
          [B2] ERROR:  canceling statement due to lock timeout
          [C2] reader finished after 2s from migration start

          ## Part 7B, A: a REPEATABLE READ export, now on another table; an INSERT and an EXPLAIN queue too
           115 | settlement-export | AccessShareLock     | t
           122 | flyway            | AccessExclusiveLock | f
           129 | explain           | AccessShareLock     | f
           142 | checkout-read     | AccessShareLock     | f
           143 | checkout-insert   | RowExclusiveLock    | f
          [explain] ERROR:  canceling statement due to lock timeout
          -- 12:42:02 select pg_cancel_backend(122)  (the migration)
          [flyway] ERROR:  canceling statement due to user request
          [read] finished 12:42:02, waited 5s
          [insert] finished 12:42:02, waited 5s

          ## Part 7B, B: the same queue, then pg_terminate_backend on the export instead
          relfilenode before: 16397
          -- 12:42:11 select pg_terminate_backend(214)  (the long transaction)
          [export] FATAL:  terminating connection due to administrator command
          [flyway] Time: 4627.816 ms (00:04.628)
          [read] finished 12:42:12, waited 3s
          relfilenode after: 16397
           substitution_pref | t             | {allow}

          ## Part 7B, C: the migration's client container is removed while the ALTER waits
          -- 12:42:20 docker rm -f p7b-mlq-client
          -- 3 s after removing the client, at 12:42:23
           flyway            | active | Lock            | relation   | {291}
          [read] finished 12:42:40, waited 16s
          -- after the export committed, at 12:42:40
           flyway_backends
                         0
           substitution_pref_columns
                                   0

          ## Part 7B, C2: the same with client_connection_check_interval = 1s on the migration session
          -- 12:42:45 docker rm -f p7b-mlq-client2
          -- 4 s after removing the client, at 12:42:50
           application_name  | state  | wait_event_type | wait_event
           settlement-export | active | Timeout         | PgSleep
          (1 row)
        `,
      },
    },
    {
      category: 'resources',
      caption:
        'After the 7.4.0 rollout was undone at 14:15:10 and the migration backend cancelled at 14:15:20, until 14:28. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'after-undo-cancel',
        kind: 'table',
        title: 'Rollout undone, then the migration cancelled',
        columns: ['Time', 'Action or check', 'Result'],
        rows: [
          [
            '14:15:10',
            'kubectl rollout undo deployment/checkout-service',
            'the 7.4.0 pod is terminating; 12 pods on 7.3.2',
          ],
          ['14:15:16', 'kubectl get pods', 'pod checkout-7f4c9-qm2xd gone; 12 pods on 7.3.2'],
          ['14:15:18', 'pg_stat_activity', 'pid 51877 still waits (Lock, relation), with 168 sessions behind it'],
          ['14:15:20', 'SELECT pg_cancel_backend(51877)', 't'],
          ['14:15:21', 'Sessions waiting on a lock', '0'],
          ['14:15:30', 'HikariCP, every checkout-service pod', 'active 1 to 3, pending 0'],
          [
            '14:15:21 to 14:25:21',
            'Completed checkouts',
            '3.6 per second on average (forecast 2.5): customers coming back',
          ],
          ['14:15:21 to 14:25:21', 'Extra checkouts above forecast', '660'],
          ['14:16', 'Courier status updates', 'succeeding; the app resends the queued updates'],
          [
            '14:23:40',
            'settlement-export',
            'transaction committed; file uploaded at 14:27:50, before the 15:30 cutoff',
          ],
          ['14:28', 'orders.substitution_pref', 'does not exist; 7.4.0 is not deployed'],
        ],
      },
    },
    {
      category: 'resources',
      caption:
        'After only the migration backend was cancelled at 14:15:20, with the 7.4.0 rollout left as it was. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'after-cancel-only',
        kind: 'table',
        title: 'Migration cancelled, rollout left running',
        columns: ['Time', 'Event', 'Result'],
        rows: [
          ['14:15:20', 'SELECT pg_cancel_backend(51877)', 't; the queue drains'],
          ['14:15:21', 'Checkouts', 'completing again'],
          [
            '14:15:24',
            'Pod checkout-7f4c9-qm2xd',
            'Flyway: migration V87 failed (canceling statement due to user request); container exits',
          ],
          ['14:15:34', 'Kubelet', 'restarts the container after a 10 s back-off'],
          [
            '14:15:47',
            'Pod checkout-7f4c9-qm2xd',
            'Migrating schema "public" to version "87 - add substitution preference"',
          ],
          ['14:15:47', 'pg_stat_activity', 'a new ALTER waits for AccessExclusiveLock behind pid 48213'],
          ['14:15:50', 'HikariCP, every checkout-service pod', 'active 10, pending 17'],
          ['14:16 onwards', 'Completed checkouts', '0 per second'],
        ],
        caption: 'Checkouts completed for 26 seconds.',
      },
    },
    {
      category: 'resources',
      caption:
        'After the settlement-export session was terminated at 14:15:20. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'after-terminate',
        kind: 'table',
        title: 'Reporting transaction terminated',
        columns: ['Time', 'Event', 'Result'],
        rows: [
          ['14:15:20', 'SELECT pg_terminate_backend(48213)', 't'],
          [
            '14:15:20',
            'settlement-export',
            'FATAL: terminating connection due to administrator command; run failed after 44 minutes',
          ],
          [
            '14:15:20',
            'ALTER TABLE orders ADD COLUMN substitution_pref',
            'lock granted; completes 38 ms later, no table rewrite',
          ],
          ['14:15:21', 'Sessions waiting on a lock', '0; checkouts completing again'],
          ['14:15:52', 'Pod checkout-7f4c9-qm2xd', 'Ready; the rollout continues on its own'],
          ['14:21:50', 'Deploy checkout-service 7.4.0', '12 of 12 pods updated, during the incident'],
          ['14:25', 'settlement-export rerun', 'started from the beginning; expected end 15:17, upload by 15:21'],
          ['15:21', 'Slack before the 15:30 payout cutoff', '9 minutes, if the rerun takes its median time'],
        ],
      },
    },
    {
      category: 'resources',
      caption:
        'After checkout-service was scaled from 12 to 24 pods at 14:13. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'after-scale-out',
        kind: 'table',
        title: 'checkout-service scaled to 24 pods',
        columns: ['Measure', 'At 14:12', 'At 14:16'],
        rows: [
          ['orders-db client connections', '256 of 297', '297 of 297'],
          ['New checkout-service connections refused (FATAL: sorry, too many clients already)', 0, 79],
          ['Sessions waiting on a lock behind pid 51877', 168, 209],
          ['catalog-service errors (connections replaced at max lifetime are refused)', '0.1%', '2.8%'],
          ['Completed checkouts per second', 0, 0],
        ],
      },
    },
    {
      category: 'resources',
      caption:
        'After the 7.4.0 rollout was undone at 14:13:00 and nothing else was changed. Exhibit data: synthetic but consistent (one model; see the consistency script of this incident).',
      exhibit: {
        id: 'after-rollback',
        kind: 'table',
        title: 'Rollout undone, nothing else changed',
        columns: ['Time', 'Check', 'Result'],
        rows: [
          ['14:13:00', 'kubectl rollout undo deployment/checkout-service', 'the 7.4.0 pod is deleted at 14:13:04'],
          [
            '14:13:20',
            'pg_stat_activity, pid 51877',
            'active, Lock, relation, blocked_by {48213}; client address of the deleted pod',
          ],
          ['14:13:20', 'Sessions waiting behind pid 51877', 168],
          ['14:16', 'Completed checkouts per second', 0],
        ],
        caption:
          'PostgreSQL notices a closed client connection only at its next read or write on the socket, unless client_connection_check_interval is set; it is 0 here.',
      },
    },
  ],

  initialEvidence: ['checkout-dashboard', 'status-1409'],
  budgetMinutes: 30,

  steps: [
    {
      id: 'pg-activity',
      kind: 'db-sessions',
      label: 'Read pg_stat_activity on the primary with wait events and pg_blocking_pids',
      costMinutes: 3,
      reveals: ['pg-activity'],
      value: 'key',
      rationale:
        'The decisive view. 169 sessions wait on a relation lock. The application sessions are blocked by pid 51877, the Flyway ALTER, and the ALTER is blocked by pid 48213, a transaction open since 13:31:07. The chain reads from right to left: blocked_by points at the migration, not at the export.',
    },
    {
      id: 'pg-locks',
      kind: 'db-sessions',
      label: 'Read pg_locks on the orders table',
      costMinutes: 2,
      reveals: ['pg-locks'],
      value: 'key',
      rationale:
        "Shows why plain reads and inserts wait. The only granted lock is the export's AccessShareLock, which is compatible with them. What they cannot pass is the ungranted AccessExclusiveLock request queued ahead of them, which conflicts with every mode.",
    },
    {
      id: 'blocker-owner',
      kind: 'other',
      label: 'Find out what pid 48213 is, who owns it and what ending it would cost',
      costMinutes: 3,
      reveals: ['settlement-job'],
      value: 'key',
      rationale:
        'The mitigation decision depends on it. The head of the chain is the daily payout export, about 77% done, with a 15:30 cutoff and no way to resume. That makes cancelling the migration the cheap move and terminating the export the expensive one.',
    },
    {
      id: 'migration-config',
      kind: 'config',
      label: 'Read the 7.4.0 migration and how checkout-service runs migrations',
      costMinutes: 3,
      reveals: ['migration-file'],
      value: 'key',
      rationale:
        'Shows three things a mitigation must respect: the migration runs in every new pod at startup, it has no lock_timeout, and the startup probe tolerates 15 minutes. So cancelling the ALTER alone invites a restarted pod to run it again.',
    },
    {
      id: 'rollout-events',
      kind: 'deploys',
      label: 'Read the Kubernetes events and startup log of the 7.4.0 pod',
      costMinutes: 2,
      reveals: ['rollout-events'],
      value: 'supporting',
      rationale:
        'Puts the start of the queue at 14:02:44, the moment Flyway began V87, and shows the pod stuck before readiness. It confirms that the deploy started the queue without any 7.4.0 code serving traffic.',
    },
    {
      id: 'deploys',
      kind: 'deploys',
      label: 'Review recent changes to checkout, settlement and orders-db',
      costMinutes: 1,
      reveals: ['deploy-history'],
      value: 'supporting',
      rationale:
        'Explains why this deploy met a long transaction when earlier ones did not: six days ago the export moved from 06:00 to 13:30 and now overlaps the lunchtime deploy window.',
    },
    {
      id: 'checkout-logs',
      kind: 'logs',
      label: 'Read the checkout-service and gateway logs',
      costMinutes: 3,
      reveals: ['checkout-log'],
      value: 'supporting',
      rationale:
        'Pool timeouts with all 10 connections active, and 504s for requests that did get a connection. It shows the pool is the symptom, but it does not say what the connections are waiting for.',
    },
    {
      id: 'pool-metrics',
      kind: 'pools',
      label: 'Check the HikariCP gauges of a checkout-service pod',
      costMinutes: 2,
      reveals: ['hikari-metrics'],
      value: 'supporting',
      rationale:
        'Active jumps from 1 or 2 to the maximum of 10 within one sample of 14:02:44 and stays there, with 17 threads pending. Connections that never come back point at the database side, not at a slow handler.',
    },
    {
      id: 'version-traffic',
      kind: 'metrics',
      label: 'Check which version served the failing requests',
      costMinutes: 2,
      reveals: ['version-traffic'],
      value: 'supporting',
      rationale:
        'Ends the "7.4.0 is slow" theory in two minutes: the 7.4.0 pod has never been Ready and has served no request. Every failure came from 7.3.2.',
    },
    {
      id: 'impact',
      kind: 'metrics',
      label: 'Size the checkout impact from gateway and order metrics',
      costMinutes: 2,
      reveals: ['checkout-impact'],
      value: 'supporting',
      rationale:
        'Gives the incident commander the figures for the decision and the updates: about 150 checkouts lost per minute, EUR 90,072 of baskets failed by 14:12, and no payment taken for a failed checkout.',
    },
    {
      id: 'db-resources',
      kind: 'metrics',
      label: 'Check CPU of the orders-db primary',
      costMinutes: 2,
      reveals: ['db-resources'],
      value: 'low',
      rationale:
        'CPU fell from about 34% to 6% when the trouble started. That rules out overload, and the drop itself is a hint: 169 sessions are waiting, not working. The 6% is about one busy core of 16, the export.',
    },
    {
      id: 'trace',
      kind: 'traces',
      label: 'Open a trace of a failed checkout',
      costMinutes: 3,
      reveals: ['trace-checkout'],
      value: 'low',
      rationale:
        'Shows an INSERT that never finished, which reads like a slow query. The trace cannot tell waiting for a lock from executing, so it invites an index hunt; pg_stat_activity answers the question directly.',
    },
    {
      id: 'explain',
      kind: 'query-plan',
      label: 'EXPLAIN ANALYZE the checkout queries on the primary',
      costMinutes: 6,
      reveals: ['explain-attempt'],
      value: 'misleading',
      rationale:
        "Costs six minutes and is slow and indirect evidence at best. EXPLAIN on the primary needs an AccessShareLock on orders too, so it joined the same queue and hung; the engineer's session became waiter number 170. On the replica the plan is a 0.08 ms index scan.",
    },
    {
      id: 'code-diff',
      kind: 'other',
      label: 'Review the 7.4.0 code diff for slow queries',
      costMinutes: 4,
      reveals: ['code-diff'],
      value: 'misleading',
      rationale:
        'The diff does add a query on orders, and that seems to confirm the theory everyone already holds. But that code has never run in production: the pod that contains it never became Ready.',
    },
    {
      id: 'local-repro',
      kind: 'other',
      label: 'Compare with a local reproduction of a lock queue on PostgreSQL 17',
      costMinutes: 5,
      reveals: ['repro-observed'],
      value: 'supporting',
      rationale:
        'The recorded runs show the same pattern on a 1,000-row table: readers blocked by the ALTER, the ALTER by the transaction. They also show what each mitigation does: cancel frees the readers at once, terminate lets the metadata-only ALTER finish, and a removed client leaves its ALTER in the queue. Useful to confirm the mitigation; the live views are enough to diagnose.',
    },
  ],

  hypotheses: [
    {
      id: 'lock-queue',
      statement:
        "The 7.4.0 migration waits for an AccessExclusiveLock on orders behind the settlement export's open transaction, and every later query on orders queues behind the migration, filling the connection pools.",
      verdict: 'root',
      why: 'pg_stat_activity shows 168 application sessions blocked by pid 51877, the ALTER, and the ALTER blocked by pid 48213, open since 13:31:07. pg_locks shows the only granted lock is AccessShareLock, which the application statements do not conflict with; the queued AccessExclusiveLock request is what they cannot pass. The queue began at 14:02:44 with V87, and every pool filled within seconds.',
    },
    {
      id: 'long-reporting-txn',
      statement:
        'A 52-minute REPEATABLE READ export runs on the primary at peak with no timeout, so any DDL on orders during that hour has to wait.',
      verdict: 'contributing',
      why: 'Without a transaction holding a lock on orders, the ALTER would have taken its lock at once and finished in milliseconds. The export holds its AccessShareLock from its first read of orders until it commits, even while it reads other tables. It moved to 13:30 six days ago.',
    },
    {
      id: 'unguarded-migration',
      statement:
        'Migrations run in every pod at startup, at peak, with no lock_timeout and a 15-minute startup allowance, so a blocked migration waits without limit.',
      verdict: 'contributing',
      why: 'With `lock_timeout` of a few seconds the ALTER would have failed and left the queue after those seconds, as the recorded run shows with 2 s. Nothing in the deploy limited how long the migration could hold its place in the queue.',
    },
    {
      id: 'new-code-slow',
      statement: 'checkout-service 7.4.0 added a slow query to the order path.',
      verdict: 'wrong',
      why: 'The 7.4.0 pod has never been Ready and has served no request; all failing requests were served by 7.3.2. The new query is a 0.08 ms index scan. The deploy matters because of its migration, not its code.',
    },
    {
      id: 'table-rewrite',
      statement: 'The ALTER is rewriting the 184-million-row orders table, and that takes a long time.',
      verdict: 'wrong',
      why: 'Since PostgreSQL 11, ADD COLUMN with a non-volatile default stores the value in the catalog and rewrites nothing; the recorded run shows the same relfilenode before and after. The ALTER has not even started: it is still waiting for its lock. Once granted, it takes milliseconds.',
    },
    {
      id: 'export-blocks-directly',
      statement: "The settlement export's locks block the checkout and fulfilment queries directly.",
      verdict: 'wrong',
      why: "Their AccessShareLock and RowExclusiveLock requests are compatible with the export's AccessShareLock, and the same statements ran normally from 13:31 to 14:02. blocked_by names the migration. The export is the head of the chain, not the direct blocker.",
    },
    {
      id: 'pool-too-small',
      statement: 'The HikariCP pools are too small for the lunchtime peak.',
      verdict: 'wrong',
      why: 'The pools ran at 1 or 2 active connections of 10 until 14:02:44 at the same traffic. Every connection now waits on a lock; a larger pool only adds waiters, and orders-db has 41 free connection slots.',
    },
  ],

  mitigations: [
    {
      id: 'undo-then-cancel',
      text: 'Undo the 7.4.0 rollout so no pod can run the migration again, then cancel the migration backend with pg_cancel_backend',
      effect: 'resolves',
      why: 'Cancelling the ALTER removes the AccessExclusiveLock request from the queue, and every waiting statement is granted at once. Undoing the rollout first stops the restarted pod from queuing a new ALTER. The export continues, and the only work lost is a migration that can run again later with a lock timeout.',
      consequence:
        'The 7.4.0 pod terminates, but its backend keeps its place in the queue until it is cancelled at 14:15:20. Within a second no session waits on a lock, the pools return to 1 to 3 active connections and checkouts complete at 3.6 per second for ten minutes as customers come back. The export commits at 14:23:40 and makes the payout cutoff. 7.4.0 is not deployed, and the column does not exist yet.',
      evidence: ['after-undo-cancel'],
    },
    {
      id: 'cancel-only',
      text: 'Cancel the migration backend with pg_cancel_backend and leave the rollout as it is',
      effect: 'reduces',
      why: 'Clears the queue immediately, but Flyway reports the failure, the container exits, and the kubelet restarts it. The restarted pod runs V87 again while the export still holds its lock, and the queue forms again.',
      consequence:
        'Checkouts complete for 26 seconds. At 14:15:47 the restarted pod starts V87 again, a new ALTER queues behind pid 48213, and the pools are full again three seconds later. Each restart repeats the cycle until the export commits or the rollout is stopped.',
      evidence: ['after-cancel-only'],
    },
    {
      id: 'terminate-export',
      text: 'Terminate the settlement export session with pg_terminate_backend so the migration can take its lock',
      effect: 'reduces',
      why: 'Checkout comes back as fast as with a cancel, because the metadata-only ALTER then takes milliseconds. But the outage moves to partner stores: a 44-minute payout run is lost and must start again 65 minutes before the cutoff. The 7.4.0 rollout also resumes on its own in the middle of the incident.',
      consequence:
        'The export fails with "terminating connection due to administrator command". The ALTER completes 38 ms after it gets the lock, the queue drains and checkouts complete. The 7.4.0 pod becomes Ready and the rollout finishes at 14:21:50 without anyone deciding to continue it. The rerun is expected to end at 15:17, which leaves 9 minutes of slack before the 15:30 payout cutoff.',
      evidence: ['after-terminate'],
    },
    {
      id: 'rollback-only',
      text: 'Undo the 7.4.0 rollout and wait for checkouts to recover',
      effect: 'neutral',
      why: 'Removes the pod, not the lock request. The server backend of the deleted pod stays in the queue until it is granted the lock or cancelled, because PostgreSQL notices a closed connection only at its next socket read or write, and `client_connection_check_interval` is 0.',
      consequence:
        'The pod is gone at 14:13:04, but pid 51877 still waits on the lock at 14:13:20 with 168 sessions behind it. Checkouts stay at zero. Left alone, the queue clears when the export commits at about 14:23; the orphaned ALTER then runs and rolls back, because its client is no longer there to commit.',
      evidence: ['after-rollback'],
    },
    {
      id: 'scale-out',
      text: 'Scale checkout-service from 12 to 24 pods to add connections and threads',
      effect: 'harmful',
      why: "Every new connection joins the same lock queue, so no checkout completes. The new pods also use up the database's free connection slots, and other services start to fail.",
      consequence:
        'orders-db reaches 297 of 297 connections. 79 new connections are refused with "sorry, too many clients already", 41 more sessions wait behind the ALTER, and catalog-service starts failing as it replaces connections that reach their maximum lifetime. Browsing, which had been fine, now shows errors.',
      evidence: ['after-scale-out'],
    },
    {
      id: 'restart-db',
      text: 'Fail over orders-db to the replica to clear all locks',
      effect: 'harmful',
      why: 'Clears the queue by ending every session: the export, every in-flight checkout and every catalog query. It takes the whole marketplace down for the failover instead of only checkout. When the 7.4.0 pod reconnects, Flyway runs the ALTER on the new primary straight away, so the deploy continues without anyone deciding it should.',
      consequence:
        'Browsing and checkout fail for the duration of the failover and the connection storm after it. The export is lost as if it had been terminated. Replica lag and promotion risk are added to an incident that had one well-understood cause.',
    },
  ],

  fixes: [
    {
      id: 'lock-timeout-retry',
      text: 'Run every migration with SET lock_timeout of a few seconds, retried a bounded number of times with backoff, and fail the deploy if all attempts time out',
      quality: 'root',
      why: "Bounds the damage of a blocked DDL statement to the timeout instead of the blocker's lifetime: the recorded run shows a reader queued behind a 2 s timeout finishing about 2 s after the ALTER started. A failed deploy is visible and harmless; a waiting one stops the table. Retries must be bounded and spaced, or each attempt puts back a few seconds of queue.",
    },
    {
      id: 'migration-job-preflight',
      text: 'Run migrations once, as a separate pre-deploy job, and check for blockers first: refuse to start if a transaction older than 60 s holds a lock on the target table',
      quality: 'defense',
      why: 'A pod restart can then never re-run DDL in the middle of an incident, and the job can see the blocker before it joins the queue. The check is advisory, because a long transaction can start between the check and the DDL, so it complements lock_timeout and does not replace it.',
    },
    {
      id: 'reporting-off-primary',
      text: 'Move the settlement export off the primary, to the replica or a snapshot, and give reporting roles transaction_timeout, statement_timeout and idle_in_transaction_session_timeout',
      quality: 'defense',
      why: "Removes the most likely long lock holder from the primary and caps the rest. An active 52-minute transaction is not idle, so idle_in_transaction_session_timeout alone would not have ended it; `transaction_timeout` (new in PostgreSQL 17) caps the whole transaction, but it must sit above the job's 56-minute maximum (say 70 minutes), so it guards against runaway runs and would not have shortened this incident. On a hot standby the replayed AccessExclusiveLock of a migration conflicts with the export's AccessShareLock: recovery cancels the export after `max_standby_streaming_delay`, or, if that is -1, replay stalls and the replica lags. A replica used for the export needs that trade-off chosen deliberately.",
    },
    {
      id: 'expand-contract-off-peak',
      text: 'Separate schema changes from code rollouts with expand and contract, and run DDL outside peak',
      quality: 'defense',
      why: 'The expand step (add the column) ships and runs on its own, in a quiet window chosen for it, and the code that uses the column follows once it exists. Deploying code at lunchtime then never involves an AccessExclusiveLock on a hot table.',
    },
    {
      id: 'lock-wait-alerts',
      text: 'Alert on sessions waiting on locks for more than 10 s and on the age of the oldest transaction on the primary, and turn on log_lock_waits',
      quality: 'defense',
      why: 'The queue was visible in pg_stat_activity from 14:02:44, but the first signal was the business metric at 14:05, and the first look at the database came later. A lock-wait alert names the blocked table and the head of the chain directly.',
    },
    {
      id: 'bigger-pools',
      text: 'Raise the HikariCP pool size to 30 and connectionTimeout to 30 s',
      quality: 'cosmetic',
      why: 'Changes how requests fail, not whether they fail: more connections wait on the same lock and customers wait 30 s instead of 5 s for the error. It also eats into the connection budget that other services need.',
    },
    {
      id: 'auto-kill-blockers',
      text: 'Make the migration wrapper terminate every session that blocks its DDL',
      quality: 'harmful',
      why: "Turns every migration into a decision to end other teams' work without asking: payouts, exports, in-flight checkouts. It hides the long transactions instead of fixing them and makes a routine deploy capable of breaking a business process.",
    },
  ],

  notesRubric: [
    {
      id: 'chain',
      text: 'Reads the blocking chain correctly: applications blocked by the ALTER, the ALTER blocked by the export',
      weight: 3,
      level: 'must',
    },
    {
      id: 'queue-rule',
      text: 'Explains why compatible reads and inserts still wait: a later request does not overtake a queued conflicting one',
      weight: 3,
      level: 'must',
    },
    {
      id: 'mitigation-choice',
      text: 'Chooses between cancelling the DDL and terminating the export from what each costs, and stops the rollout from re-running the migration',
      weight: 3,
      level: 'must',
    },
    {
      id: 'decoys',
      text: 'Dismisses the slow-code, table-rewrite and pool-size theories from evidence: the 7.4.0 pod served nothing, the DDL is metadata-only, and the pools were idle before',
      weight: 2,
      level: 'senior',
    },
    {
      id: 'duration',
      text: 'Notes that the outage lasts as long as the blocker, not as long as the DDL',
      weight: 2,
      level: 'senior',
    },
    {
      id: 'orphan',
      text: 'Notes that deleting the pod does not remove its backend from the queue',
      weight: 1,
      level: 'staff',
    },
  ],

  debrief: {
    narrative:
      "At 13:31:07 the daily settlement export opened its REPEATABLE READ transaction on the primary and read `orders`. From that moment it held an AccessShareLock on the table, which it would keep until it committed, about 52 minutes later, even while it worked through other tables. Six days earlier the job had moved from 06:00 to 13:30 so that partner stores would be paid the same day.\n\nAt 14:02:10 the deploy of checkout-service 7.4.0 started a single new pod. Its Flyway step began V87 at 14:02:44: `ALTER TABLE orders ADD COLUMN substitution_pref text NOT NULL DEFAULT 'allow'`. The review had rightly said it would not rewrite the table. It still needed an AccessExclusiveLock, which conflicts with every lock mode, including the export's AccessShareLock. With no lock_timeout, it waited.\n\nEvery statement on `orders` that arrived after that waited too. Checkout inserts and order reads are compatible with the export, and they had run beside it for half an hour. But a lock request does not pass an earlier conflicting request in the queue, and the ALTER was first in line. Each statement held its pooled connection while it waited. Within three seconds all 120 checkout connections and all 48 fulfilment connections were stuck, new requests timed out in the pool after 5 s, and requests that had got a connection hit the gateway's 20 s limit. Browsing, which never touches `orders`, carried on, and database CPU fell to 6%.\n\nThe channel blamed the new code. But the 7.4.0 pod had never been Ready and had served nothing. Only its migration had run. pg_stat_activity showed the chain at once: 168 sessions blocked by the ALTER, the ALTER blocked by the export. pg_locks showed why.\n\nThe ALTER would finish in milliseconds once granted, so the outage would last exactly as long as the export: until about 14:23 if nobody acted. Either end of the chain could be cut. Ending the export would lose 44 minutes of a payout run with a 15:30 cutoff and let the rollout continue mid-incident. Cancelling the migration lost nothing that could not be retried, provided the pod could not start it again. The team undid the rollout and cancelled the backend, which had outlived its pod, at 14:15:20. The queue drained within a second.",
    idealPath: ['pg-activity', 'pg-locks', 'blocker-owner', 'migration-config', 'rollout-events'],
    alternativePaths: [
      {
        steps: ['pool-metrics', 'checkout-logs', 'pg-activity', 'pg-locks', 'blocker-owner', 'migration-config'],
        note: 'Starting from the application: the pool is full and never drains, so the question becomes what the connections wait for, which pg_stat_activity answers. It costs a few minutes more and reaches the same chain.',
      },
      {
        steps: ['version-traffic', 'rollout-events', 'pg-activity', 'pg-locks', 'blocker-owner', 'migration-config'],
        note: 'Starting from the deploy: the new code served nothing, so the deploy can only have hurt through its migration; the startup log dates the queue to V87, the sessions view shows the chain and pg_locks shows why the readers wait.',
      },
    ],
    prevention:
      "- Give every migration `SET lock_timeout` of a few seconds, with bounded, spaced retries, and treat a timeout as a failed deploy. The worst case then is a few seconds of queue and a retry later, not an outage that lasts as long as someone else's transaction.\n- Run migrations as one pre-deploy job, not at pod startup. Before the DDL, check pg_stat_activity and pg_locks for transactions older than a minute on the target table, and do not start if there are any.\n- Keep long reports off the primary, or cap them with `transaction_timeout` (PostgreSQL 17), `statement_timeout` and `idle_in_transaction_session_timeout` on their roles.\n- Use expand and contract so that schema changes ship separately from code and run in a quiet window.\n- Alert on lock waits and transaction age, and turn on `log_lock_waits`.\n- Before cutting a blocking chain, find out what is at each end and what ending it costs.\n- Study: the lesson databases-online-schema-migration and the question databases-migrations-008.",
    interviewAngle:
      "This incident tests whether you can read a lock chain and choose between cuts under business pressure. Weak answers roll back the code, enlarge the pool, or say the readers are blocked by the long transaction. Strong answers read blocked_by from right to left, explain the queue rule, and say the outage lasts as long as the blocker, not as long as the catalog-only DDL. They cancel the migration rather than terminate a payout job, and they stop the rollout first so the pod cannot queue it again. They know that deleting the pod leaves its backend waiting. Staff-level answers turn this into a migration policy: lock_timeout with retry, a pre-flight check for blockers, expand and contract, reporting off the primary. They also note that a scheduling change in another team's job created the overlap.",
  },

  references: [
    {
      title: 'PostgreSQL 17 documentation: Explicit Locking, Table-Level Locks and Table 13.2 Conflicting Lock Modes',
      url: 'https://www.postgresql.org/docs/17/explicit-locking.html',
      kind: 'official',
      locator: '13.3.1 Table-Level Locks',
    },
    {
      title:
        'PostgreSQL 17 documentation: ALTER TABLE (lock level; ADD COLUMN with a non-volatile DEFAULT needs no rewrite)',
      url: 'https://www.postgresql.org/docs/17/sql-altertable.html',
      kind: 'official',
      locator: 'Description and Notes',
    },
    {
      title:
        'PostgreSQL 17 documentation: Client Connection Defaults (lock_timeout, statement_timeout, transaction_timeout, idle_in_transaction_session_timeout)',
      url: 'https://www.postgresql.org/docs/17/runtime-config-client.html',
      kind: 'official',
      locator: '19.11.1 Statement Behavior',
    },
    {
      title: 'PostgreSQL 17 documentation: System Information Functions (pg_blocking_pids, hard and soft blocks)',
      url: 'https://www.postgresql.org/docs/17/functions-info.html',
      kind: 'official',
    },
    {
      title: 'PostgreSQL 17 documentation: System Administration Functions (pg_cancel_backend, pg_terminate_backend)',
      url: 'https://www.postgresql.org/docs/17/functions-admin.html',
      kind: 'official',
      locator: 'Server Signaling Functions',
    },
    {
      title: 'PostgreSQL 17 documentation: Connections and Authentication (client_connection_check_interval)',
      url: 'https://www.postgresql.org/docs/17/runtime-config-connection.html',
      kind: 'official',
    },
  ],

  lab: {
    startingHypotheses: [
      'The new checkout-service code is slow.',
      'The database is overloaded.',
      'The migration is rewriting the orders table.',
      'The connection pools are too small for the peak.',
      'Something holds locks on orders and the checkout queries wait for it.',
      'The deploy broke the database connection settings.',
    ],
    misleading: [
      {
        exhibit: 'migration-file',
        explanation:
          'The migration looks harmless, and the review comment is correct as far as it goes: since PostgreSQL 11, adding a column with a non-volatile default is metadata-only and rewrites nothing. But "no rewrite" is not "no lock". Every form of this ALTER needs an AccessExclusiveLock for a moment, and the moment can last as long as the oldest transaction on the table.',
      },
      {
        exhibit: 'db-resources',
        explanation:
          'Low database CPU reads as "the database is fine, look elsewhere". In a lock queue the database is idle because almost every session is waiting. CPU that falls while the number of active sessions rises points at waiting, which pg_stat_activity shows by wait event.',
      },
      {
        exhibit: 'code-diff',
        explanation:
          'The diff adds a query on orders, and the outage started a minute after the deploy began, so "the new code is slow" seems obvious. But the pod with the new code was never Ready and served no request. The deploy hurt through its migration, which runs before the code serves anything.',
      },
      {
        exhibit: 'trace-checkout',
        explanation:
          'An INSERT that ran for 20 s looks like a slow statement. A trace measures time, not what the time was spent on: a statement waiting for a lock and a statement working look the same. The wait event tells them apart.',
      },
    ],
    recovery: {
      signals:
        'Immediately: zero sessions with wait_event_type Lock on orders, HikariCP pending at 0 and active back to 1 to 3 per pod, completed checkouts above forecast for a while as customers return, then back at about 2.5 per second. Within minutes: courier updates succeeding and the queued ones resent, and no 7.4.0 pod starting or restarting. Keep watching until the export commits: if anything else tries DDL on orders before then, the queue returns. Then confirm the payout file reached the provider before 15:30.',
      rootCause:
        'Cancelling the migration ended the outage but changed nothing that caused it. The migration still has no lock timeout, still runs at pod startup, and the export still holds a 52-minute transaction on the primary during the deploy window. Until lock_timeout with retry is in place, 7.4.0 must not be redeployed while the export runs. Releasing it needs a migration run outside the export window, with lock_timeout set by hand, and the code rollout after it.',
    },
    rubric: {
      evidence: [
        {
          id: 'read-chain',
          text: 'Finds the chain in pg_stat_activity with pg_blocking_pids: 168 sessions blocked by the ALTER, the ALTER blocked by pid 48213',
          weight: 3,
          level: 'must',
        },
        {
          id: 'read-locks',
          text: 'Uses pg_locks to show the only granted lock is AccessShareLock and the ungranted AccessExclusiveLock is first in line',
          weight: 2,
          level: 'must',
        },
        {
          id: 'identify-blocker',
          text: 'Finds out what the blocker is, who owns it and what ending it would cost before choosing a mitigation',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'discount-decoys',
          text: 'Rules out the new code from version traffic and the rewrite from the ALTER TABLE notes, without spending the budget on them',
          weight: 1,
          level: 'must',
        },
      ],
      reasoning: [
        {
          id: 'queue-rule',
          text: 'Explains that compatible requests wait behind a queued conflicting request, which is why plain SELECTs stopped',
          weight: 3,
          level: 'must',
        },
        {
          id: 'duration-from-blocker',
          text: 'Explains that the outage lasts as long as the blocking transaction, because the ALTER itself is catalog-only',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'restart-reruns',
          text: 'Sees that Flyway at startup will re-run the migration after a cancel, and that a deleted pod leaves its backend waiting',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'timeouts-distinct',
          text: 'Distinguishes lock_timeout, statement_timeout, idle_in_transaction_session_timeout and transaction_timeout, and says which would have helped where',
          weight: 2,
          level: 'staff',
        },
      ],
      recovery: [
        {
          id: 'stop-rerun-first',
          text: 'Stops the rollout from re-running the migration before cancelling it',
          weight: 3,
          level: 'must',
        },
        {
          id: 'cancel-over-terminate',
          text: 'Cancels the migration rather than terminating the export, and states what terminating would cost',
          weight: 3,
          level: 'must',
        },
        {
          id: 'no-capacity',
          text: 'Does not add pods, pool size or a failover, which add waiters or widen the outage',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'safe-redeploy',
          text: 'Plans the 7.4.0 release with the migration run separately, with lock_timeout, outside the export window',
          weight: 2,
          level: 'senior',
        },
      ],
    },
    postmortem: {
      contributing:
        '- The migration ran in every new pod at startup, with `lock_timeout` 0, so a blocked ALTER could hold the head of the lock queue indefinitely.\n- The settlement export held one 52-minute REPEATABLE READ transaction on the primary. It had moved to 13:30 six days earlier, into the lunchtime deploy window, and nobody connected its schedule with deploy timing.\n- Reporting roles had no `transaction_timeout` or `statement_timeout`.\n- The review judged the migration by rewrite cost ("metadata-only") and not by the lock it needs.\n- The startup probe allowed 15 minutes, so nothing in the deploy noticed a migration stuck for minutes.\n- Checkout and fulfilment share one hot table, so one queue stopped ordering and delivery tracking together.',
      detection:
        'The queue existed from 14:02:44 and pg_stat_activity showed it, but nothing watched lock waits. The first signal was the SEV-1 business alert at 14:05, after 2 minutes 16 seconds of zero checkouts, and the first look at the database came after the channel had spent time on the new code. An alert on sessions waiting on a lock for over 10 s would have fired at about 14:02:55 and named the table. `log_lock_waits` would have logged the waiting ALTER after one second.',
      actions:
        "- Wrap every migration in `SET lock_timeout = '3s'` with bounded, spaced retries; a deploy fails when they run out. Owner: platform team. Verified by a test that holds a lock on a table and expects the deploy to fail within the retry budget.\n- Move migrations to a single pre-deploy job with a pre-flight check for transactions older than 60 s on the target tables. Owner: platform team.\n- Run settlement-export against a reporting replica, choosing `max_standby_streaming_delay` knowingly: replayed DDL either cancels the export or stalls replay. Set `transaction_timeout` above the job's 56-minute maximum (for example 70 minutes) and `statement_timeout` on reporting roles, as guards against runaway runs. Owner: finance data team.\n- Alert on lock waits over 10 s and on transaction age on the primary; enable `log_lock_waits`. Owner: SRE.\n- Adopt expand and contract for schema changes on hot tables, run outside peak. Owner: checkout team.\n- Release 7.4.0 with V87 applied by hand under lock_timeout before 13:30 or after the export, then the code rollout. Owner: checkout team.",
    },
  },

  leadership: {
    roles: [
      {
        role: 'incident-commander',
        responsibilities: [
          'Freeze all deploys to orders-db services and decide which end of the blocking chain to cut, with the reason recorded',
          "Get the finance data owner's view before any action on the export, and the checkout owner's before touching the rollout",
          'Set the update cadence: status page every 15 minutes, internal audiences every 15 to 30',
        ],
        constraints: [
          'Does not run commands on production',
          "Ending another team's job needs that team informed first, unless every minute of waiting is clearly worse",
        ],
      },
      {
        role: 'operations-lead',
        responsibilities: [
          'Undo the 7.4.0 rollout, confirm no 7.4.0 pod remains, then cancel the migration backend',
          'Confirm the queue is empty and the pools have drained, and watch for any new DDL on orders until the export commits',
          'Keep the terminate command for the export ready but unused unless the commander decides otherwise',
        ],
        constraints: [
          'One production change at a time, each read back before the next',
          'No pod scaling, pool changes or failover while the chain is in place',
          'Does not redeploy 7.4.0 during the incident',
        ],
      },
      {
        role: 'communications-lead',
        responsibilities: [
          'Post the status page update within 10 minutes of the page and keep it current',
          'Brief support and customer success with what customers and partner stores will see and what to say',
          'Send executives the impact in orders and money, the decision and its cost',
        ],
        constraints: [
          'Every figure comes from an exhibit or the operations lead, with its time',
          'No cause and no time to resolve on the status page until they are confirmed',
        ],
      },
      {
        role: 'scribe',
        responsibilities: [
          'Record pids, times and every command run, with who approved it',
          'Record the cut decision, the options rejected and why',
        ],
        constraints: ['Records observations and decisions, not who is at fault'],
      },
      {
        role: 'subject-matter-expert',
        responsibilities: [
          'The DBA reads the lock chain and confirms which pid to cancel',
          'The finance data on-call explains what ending the export would cost and how long a rerun takes',
          'The checkout owner confirms that 7.3.2 runs without the new column',
        ],
        constraints: ['Advise the operations lead; make no production change on their own'],
      },
      {
        role: 'business-owner',
        responsibilities: [
          'Head of marketplace: accepts the cost of each option, and owns the partner payout promise',
          'Decides on a goodwill gesture for customers whose checkout failed, after recovery',
        ],
        constraints: [
          'Partner payouts are a contractual same-day promise',
          'No compensation is promised publicly during the incident',
        ],
      },
    ],
    stakeholders: [
      {
        audience: 'engineering',
        needs:
          'The chain (ALTER behind the export, everything behind the ALTER), who changes what, the deploy freeze, and the signals that would change the plan.',
        cadence: '10 minutes in the incident channel',
      },
      {
        audience: 'support',
        needs:
          'What customers see (checkout fails, browsing works, delivery tracking stale), that no payment was taken for a failed checkout, what to say, and what not to promise.',
        cadence: '15 minutes, and at once when checkout recovers',
      },
      {
        audience: 'customer-success',
        needs:
          "For the account managers of partner stores: no new orders since 14:03, whether today's payouts are at risk, and when orders resume. Stores will call because their tablets have gone quiet at lunchtime.",
        cadence: '30 minutes, and at once if the payout cutoff is at risk',
      },
      {
        audience: 'product',
        needs: 'That 7.4.0 (substitution preferences) is held back, why, and what has to change before it ships.',
        cadence: 'At recovery, then in the postmortem',
      },
      {
        audience: 'executives',
        needs:
          'Orders and money lost per minute, the decision taken and why it protects partner payouts, and when they will hear again.',
        cadence: '30 minutes, or at once if partner payouts are at risk',
      },
      {
        audience: 'customers',
        needs:
          'A public status page entry: checkout is failing, browsing works, no payment was taken for failed attempts, orders already placed will be delivered, and when the next update comes.',
        cadence: '15 minutes on the status page until resolved',
      },
    ],
    impactData: [
      {
        id: 'minutes-down',
        label: 'Minutes without a completed checkout at 14:12',
        value: 9.3,
        unit: 'minutes',
        exhibit: 'checkout-impact',
      },
      {
        id: 'sessions-failed',
        label: 'Checkout sessions (baskets) that failed, 14:02:44 to 14:12',
        value: 1390,
        unit: 'checkout sessions',
        exhibit: 'checkout-impact',
      },
      {
        id: 'attempts-failed',
        label: 'Failed checkout requests including retries, 14:02:44 to 14:12',
        value: 2363,
        unit: 'requests',
        exhibit: 'checkout-impact',
      },
      {
        id: 'checkout-rate',
        label: 'Checkouts expected at this hour',
        value: 150,
        unit: 'checkouts per minute',
        exhibit: 'checkout-impact',
      },
      {
        id: 'basket',
        label: 'Average basket',
        value: 64.8,
        unit: 'EUR per checkout',
        exhibit: 'checkout-impact',
      },
      {
        id: 'value-failed',
        label: 'Value of the failed checkout sessions at 14:12',
        value: 90072,
        unit: 'EUR (gross basket value)',
        exhibit: 'checkout-impact',
      },
      {
        id: 'courier-failed',
        label: 'Failed courier status updates at 14:12',
        value: 5004,
        unit: 'status updates',
        exhibit: 'checkout-impact',
      },
      {
        id: 'payouts',
        label: 'Partner payouts in the settlement export',
        value: 2310000,
        unit: 'EUR, to 1,240 partner stores',
        exhibit: 'settlement-job',
      },
      {
        id: 'export-runtime',
        label: 'Settlement export median runtime; a rerun starts from the beginning',
        value: 52,
        unit: 'minutes',
        exhibit: 'settlement-job',
      },
    ],
    priorities: {
      decision:
        'At 14:12 the chain is known: the migration waits behind the settlement export, and checkout, order status and courier updates wait behind the migration. Checkout loses about 150 orders a minute. The leads must choose how to restore service and which end of the chain to cut.',
      options: [
        {
          id: 'cancel-migration',
          text: 'Undo the 7.4.0 rollout, then cancel the migration backend (pg_cancel_backend)',
          tradeoff:
            'Restores checkout within seconds and costs only the migration, which can run again later under a lock timeout. The export continues and makes the payout cutoff. The feature in 7.4.0 slips. It needs two steps in order, because a cancel without the undo lets the restarted pod queue the ALTER again.',
        },
        {
          id: 'terminate-export',
          text: 'Terminate the settlement export (pg_terminate_backend) and let the migration finish',
          tradeoff:
            'Restores checkout just as fast. Discards 44 minutes of a payout run with nothing kept, leaves a rerun only 9 minutes of slack before the 15:30 cutoff for EUR 2.31 million owed to 1,240 stores, and lets the 7.4.0 rollout continue on its own during the incident. It would be the right cut if the blocker were an idle session with nothing at stake.',
        },
        {
          id: 'wait-for-export',
          text: 'Wait for the export to commit at about 14:23',
          tradeoff:
            "Ends nobody's work. But it means about 11 more minutes without checkout, about 1,650 baskets and EUR 107,000, on an estimate of the export's end that could slip by several minutes.",
        },
      ],
      constraints: [
        'Restore checkout first: every minute costs about 150 orders',
        'Prefer the cut that loses work which can be retried cheaply',
        'Do not let a deploy continue during the incident without a decision',
        "Same-day partner payouts must not be put at risk without the business owner's agreement",
      ],
    },
    escalation: [
      {
        when: 'At once: checkout has been down for 2 minutes at peak (SEV-1)',
        to: 'The executive on call and the head of marketplace',
        why: 'A full checkout outage at the weekly peak is a business event within minutes, and the business owner may have to weigh customer orders against partner payouts.',
      },
      {
        when: 'Before any action on settlement-export',
        to: 'The finance data on-call and, if termination is considered, the head of marketplace',
        why: 'Ending it can miss the same-day payout to 1,240 stores. Only the business owner can trade that promise against lost orders.',
      },
      {
        when: 'When the deploy is identified as the trigger',
        to: 'The release manager, to freeze deploys to services that use orders-db',
        why: 'Another deploy with a migration, or a retry of this one, would put a new ALTER at the head of the queue.',
      },
      {
        when: 'If the queue forms again after the cancel, or the export has not committed by 14:35',
        to: 'The incident commander, who re-opens the decision with the finance owner',
        why: 'The plan assumed nothing would re-queue DDL and the export would end around 14:23. If either is wrong, terminating the export may become the better cut, and the payout cutoff gets closer.',
      },
    ],
    referenceUpdates: [
      {
        id: 'status-page-1410',
        audience: 'customers',
        at: '14:10',
        whatHappened: 'Since about 14:03 UTC, checkout is failing for all customers on the website and in the app.',
        impact:
          'You cannot place new orders at the moment. Browsing and your basket still work. If your checkout failed, no payment was taken. Orders placed before 14:03 are not affected and we are working to deliver them as planned, though delivery tracking may not update for now.',
        currentState: 'We have identified the problem and are working on a fix.',
        actions: 'Your basket is saved; please try again after our next update.',
        nextUpdate: '14:25 UTC, or sooner if checkout is restored',
        unknowns: 'We cannot yet say exactly when checkout will be available again.',
        annotation:
          'Public, so it says what customers can and cannot do, what they most fear (were they charged, is their order safe), and when to look again. It names no internal component and makes no promise about the time to resolve, which is not known yet.',
        alternatives: [
          {
            text: '"We are experiencing degraded performance on some services."',
            whyWorse:
              'Understates a full checkout outage and does not answer whether money was taken. Customers retry blindly and contact support to ask.',
          },
          {
            text: '"A database migration in our latest deploy is blocked by a reporting job; fix in 5 minutes."',
            whyWorse:
              'Internal detail customers cannot act on, a public commitment that may slip, and blame on a job the public does not need to know about.',
          },
        ],
      },
      {
        id: 'support-1411',
        audience: 'support',
        at: '14:11',
        whatHappened:
          "Since 14:03 no checkout has completed. A database change in this afternoon's deploy is stuck and is blocking access to orders. Browsing works.",
        impact:
          'About 1,400 baskets have failed so far, and about 150 more fail each minute. Failed checkouts took no payment, because the order is written before payment is authorized. Delivery tracking and the courier app do not update. Orders placed before 14:03 are unaffected.',
        currentState: 'Cause found; mitigation in progress. Status page updated at 14:10.',
        actions:
          'Tell customers: checkout is down, no payment was taken for failed attempts, their basket is saved, and the status page has the next update. If a customer reports a charge without an order, take the order or payment reference and escalate it to the incident channel.',
        nextUpdate: '14:25, or at once when checkout recovers',
        unknowns: 'Exact recovery time. Whether we will offer a goodwill credit: do not promise one.',
        annotation:
          'Support needs a script: what customers see, the answer to "was I charged", what to do with exceptions, and what not to promise. The cause is given in one sentence they can repeat without guessing.',
        alternatives: [
          {
            text: '"Engineering is looking into checkout issues; more soon."',
            whyWorse:
              'Gives agents nothing to say about payments or orders already placed, which are most of the questions they will get.',
          },
          {
            text: '"Offer every affected customer a EUR 10 voucher."',
            whyWorse:
              'A compensation decision belongs to the business owner after recovery. Promised by agents now, it is costly and cannot be taken back.',
          },
        ],
      },
      {
        id: 'executives-1413',
        audience: 'executives',
        at: '14:13',
        whatHappened:
          "Since 14:02:44 no customer has been able to check out. A database change in this afternoon's deploy is waiting behind the daily partner-payout export, and all order traffic is queued behind the change.",
        impact:
          'About 150 orders a minute fail, about EUR 9,700 of baskets a minute. By 14:12: 1,390 failed baskets worth EUR 90,072. No payment was taken for failed attempts. Partner stores have received no orders since 14:03.',
        currentState:
          'Cause understood. We expect checkout back within a few minutes; we expect total impact of about 1,840 to 2,890 failed baskets, EUR 119,000 to 187,000 of basket value, part of which customers will place later.',
        actions:
          'We are cancelling the database change and holding back the deploy, rather than stopping the payout export. Stopping the export would also restore checkout, but it would throw away 44 minutes of the payout run and leave 9 minutes of slack for EUR 2.31 million owed to partner stores today. Deploys to these services are frozen.',
        nextUpdate: '14:30, or at once if partner payouts become at risk',
        unknowns:
          'How many failed baskets customers will place later; whether the export ends on time (expected 14:23).',
        annotation:
          'Executives need the rate of loss, the decision and what it protects, and a range for the total with its basis. It explains why the obvious alternative, ending the "reporting job", was rejected, because that is the question they will ask.',
        alternatives: [
          {
            text: '"The deploy broke checkout; we are rolling back."',
            whyWorse:
              'Wrong: a rollback alone does not clear the queue. It also sets the expectation that the rollback fixes it, which fails within minutes.',
          },
          {
            text: 'A precise figure: "EUR 90,072 lost."',
            whyWorse:
              'It is basket value at one moment, not revenue lost. It will be quoted as final and will be wrong in both directions: the outage continues, and many customers order later.',
          },
        ],
      },
      {
        id: 'customer-success-1424',
        audience: 'customer-success',
        at: '14:24',
        whatHappened:
          'From 14:03 to 14:15 no customer could check out, so partner stores received no new orders. A stuck database change in a deploy caused it.',
        impact:
          'About 1,890 baskets failed across all stores. Orders resumed at 14:15 and are running above normal as customers come back. We chose a fix that left the payout run untouched. The payout run finished on time; we will confirm delivery to the provider by 15:35.',
        currentState: 'Resolved at 14:15; monitoring.',
        actions:
          "You can tell stores that orders are flowing again, that today's payout run finished on time, and that no action is needed on their side. We confirm delivery to the provider by 15:35. Stores that ask about lost orders: we will share per-store figures after the review.",
        nextUpdate: '15:35, when the payout file is confirmed by the provider',
        unknowns: 'Per-store lost orders, which need the full analysis.',
        annotation:
          'Partner stores care about two things: orders and money. The update answers both and gives account managers a sentence they can repeat. It states what is known, that the run finished, and promises confirmation of delivery by a set time instead of promising the payout itself.',
        alternatives: [
          {
            text: '"There was a checkout outage; it is resolved."',
            whyWorse:
              'Does not answer the payout question that every store manager will ask, so each account manager has to come back to the channel.',
          },
          {
            text: 'Wait for the postmortem before telling customer success anything.',
            whyWorse:
              'Stores watched their tablets go silent at lunchtime and are already calling; account managers would face them uninformed.',
          },
        ],
      },
    ],
    referenceImpact: {
      estimates: [
        {
          id: 'sessions-total',
          label: 'Checkout sessions failed by the time checkout is restored',
          low: 1840,
          high: 2890,
          unit: 'checkout sessions',
          arithmetic:
            '2.5 checkout sessions per second (150 per minute) from 14:02:44. Low, restored at 14:15:00: 736 s × 2.5 = 1,840. High, restored at 14:22:00 (a failed first attempt, or waiting nearly as long as the export): 1,156 s × 2.5 = 2,890. In hindsight, restoring at 14:15:21 gave 757 s × 2.5 = 1,892.5, about 1,893.',
        },
        {
          id: 'value-total',
          label: 'Gross basket value of those sessions',
          low: 119200,
          high: 187300,
          unit: 'EUR',
          arithmetic:
            'Sessions × EUR 64.80. Low: 1,840 × 64.80 = 119,232, rounded to 119,200. High: 2,890 × 64.80 = 187,272, rounded to 187,300. This is basket value at risk, not lost revenue.',
        },
        {
          id: 'value-lost',
          label: 'Basket value not recovered later',
          low: 17900,
          high: 121700,
          unit: 'EUR',
          arithmetic:
            'Low: 15% of the low case does not come back: 1,840 × 0.15 × 64.80 = 17,885, rounded to 17,900. High: 65% of the high case does not come back: 2,890 × 0.65 × 64.80 = 121,727, rounded to 121,700. The 65% is the share not seen in the first 10 minutes after recovery in the actual run (660 extra checkouts of 1,893, 35% back).',
        },
        {
          id: 'cost-of-waiting',
          label: 'Extra failed baskets if the leads wait for the export to commit',
          low: 1650,
          high: 2250,
          unit: 'checkout sessions',
          arithmetic:
            'Low: commit at about 14:23, 11 minutes after 14:12: 11 × 150 = 1,650 (about EUR 107,000). High: the export runs to its slowest recent time, 56 minutes, ending at about 14:27, 15 minutes after 14:12: 15 × 150 = 2,250 (about EUR 145,800).',
        },
        {
          id: 'payout-slack',
          label: 'Slack before the 15:30 payout cutoff if the export is terminated at 14:15',
          low: -5,
          high: 14,
          unit: 'minutes',
          arithmetic:
            'Rerun from the beginning, median 52 minutes, plus 4 minutes upload. Rerun started at 14:20: ends 15:16, 14 minutes of slack. Started at 14:25: 15:21, 9 minutes. Started at 14:35, after the checkout recovery is confirmed: 15:31, 1 minute late. A slower rerun (56 minutes) takes 4 more minutes off each figure, so the low end is a 14:35 start at the slowest recent runtime: 15:35, 5 minutes late.',
        },
      ],
      assumptions: [
        'Checkout demand stays at the forecast 2.5 sessions per second for the whole outage',
        'Each failed session is one basket at the average value of EUR 64.80',
        'Between 35% and 85% of failed baskets are placed later, as observed in the first 10 minutes after recovery and estimated beyond',
        'The settlement export runs 48 to 56 minutes, median 52, as in the last 30 runs',
        'No payment was taken for a failed checkout, as the order flow writes the order before authorizing payment',
      ],
    },
    rubric: [
      {
        id: 'restore-first',
        criterion: 'Puts restoring checkout first, with the cost per minute stated',
        looksLike:
          'The decision log opens with the cost of waiting (about 150 orders and EUR 9,700 a minute) and treats "wait for the export" as an option with a price, not a default.',
      },
      {
        id: 'justify-cut',
        criterion: 'Justifies which end of the chain to cut from what each loses',
        looksLike:
          'Cancel the migration: loses a retryable DDL. Terminate the export: loses 44 minutes of payout work, risks the cutoff, and lets the rollout continue. It also says when the other choice would be right, for example an idle session with nothing at stake.',
      },
      {
        id: 'sequence-and-freeze',
        criterion: 'Sequences the mitigation and freezes deploys',
        looksLike:
          'Undo the rollout, check that the backend is still waiting, cancel it, verify the queue is empty. Deploys to orders-db services are frozen until the export commits.',
      },
      {
        id: 'update-fits-audience',
        criterion: "Each update answers the six questions in its audience's terms",
        looksLike:
          'Public status page: can I order, was I charged, is my order safe. Support: a script and exceptions. Customer success: orders and payouts. Executives: rate of loss, decision, range.',
      },
      {
        id: 'impact-range-with-arithmetic',
        criterion: 'States impact as ranges with arithmetic and assumptions',
        looksLike:
          'Failed baskets, basket value at risk and value not recovered, each with a low and a high end from the exhibits, and not presented as revenue lost.',
      },
      {
        id: 'escalate-before-terminate',
        criterion: "Escalates before acting on another team's job",
        looksLike:
          'The finance data on-call and the head of marketplace hear about the export before anyone touches it, and the release manager freezes deploys.',
      },
      {
        id: 'blameless-language',
        criterion: 'Updates and the log are blameless',
        looksLike:
          'The export reschedule, the migration review and the Flyway-at-startup setup are described as reasonable decisions whose combination nobody reviewed.',
      },
    ],
  },

  review: {
    status: 'reviewed',
    method: 'docs',
    on: '2026-12-12',
    by: 'second-model',
    checks: ['claims', 'references'],
    fingerprint: '46322e17ff4bedf3',
    limitations:
      'New incident (P7B.5) reviewed by an independent model against PostgreSQL 17 docs (explicit locking, lock and transaction timeouts, client_connection_check_interval, fast default, pg_blocking_pids); observed exhibits matched to Part 7.0 and new PostgreSQL 17.2 runs; impact arithmetic recomputed; findings applied and re-reviewed. Leadership is self-assessed rehearsal. No human review.',
  },
})
