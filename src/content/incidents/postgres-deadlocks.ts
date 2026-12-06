import { code, defineIncident } from '@/content/define'

export default defineIncident({
  id: 'incident-postgres-deadlocks',
  title: 'Bursts of failed stock reservations every quarter of an hour',
  module: 'databases',
  subtopic: 'transactions-isolation',
  difficulty: 'advanced',
  tags: ['postgresql', 'deadlock', 'lock-ordering', 'row-locks', 'batch-jobs', 'retry'],

  alert:
    '**Alert in #inventory-alerts, 14:16 UTC:** `inventory-service` returned 12 HTTP 500 responses on `POST /reservations` in the last minute (0.6% of requests). This is the seventh burst of this kind since 12:45, with 85 failed reservations in total; between bursts the error rate is zero. Every failure is logged as `CannotAcquireLockException`. Affected customers see "could not reserve stock, please try again" at checkout.',

  context: {
    summary:
      '`inventory-service` (Spring Boot 3, Spring Data JPA, 8 pods) owns the `stock_level` table in a PostgreSQL 16 database: one row per SKU with `on_hand` and `reserved` quantities. Checkout calls `POST /reservations` about 35 times per second; each call reserves stock for the 2 to 6 lines of an order in one transaction. Since today the service also imports supplier delivery files and adds the received quantities to stock. The database runs with default lock settings and `log_lock_waits = on`.',
    graph: {
      nodes: [
        { id: 'client', kind: 'client', label: 'Shop checkout', pos: [0, 80] },
        { id: 'checkout', kind: 'service', label: 'checkout-service', pos: [220, 80] },
        { id: 'inv', kind: 'service', label: 'inventory-service (8 pods)', instances: 8, pos: [440, 140] },
        { id: 'pg', kind: 'sql-db', label: 'PostgreSQL 16 (stock_level)', pos: [680, 140] },
        { id: 'files', kind: 'object-storage', label: 'Supplier delivery files', pos: [220, 240] },
        { id: 'mon', kind: 'monitoring', label: 'Prometheus, tracing', pos: [440, 300] },
      ],
      edges: [
        { id: 'e1', from: 'client', to: 'checkout', kind: 'sync' },
        { id: 'e2', from: 'checkout', to: 'inv', kind: 'sync', label: 'POST /reservations' },
        { id: 'e3', from: 'inv', to: 'pg', kind: 'sync', label: 'JPA / HikariCP' },
        { id: 'e4', from: 'inv', to: 'files', kind: 'sync', label: 'read delivery files' },
        { id: 'e5', from: 'mon', to: 'inv', kind: 'observes' },
      ],
    },
  },

  timeline: [
    { at: 'Tue 22:00', text: 'PostgreSQL minor version update during the maintenance window. No errors overnight.' },
    { at: 'Wed 12:38', text: 'inventory-service 3.9.0 deployed (rolling). No alerts.' },
    { at: 'Wed 12:45', text: 'First burst: 6 failed reservations within one minute.' },
    { at: 'Wed 13:45', text: 'Largest burst so far: 18 failed reservations.' },
    { at: 'Wed 14:16', text: 'Seventh burst. The alert is escalated to the on-call engineer.' },
    { at: 'Wed 14:18', text: 'A database administrator suggests raising deadlock_timeout "so that transactions get more time".' },
  ],

  evidence: [
    {
      category: 'db-metrics',
      caption: 'Failed reservation requests and the increase of the `deadlocks` counter in pg_stat_database, per minute.',
      exhibit: {
        id: 'error-series',
        kind: 'series',
        title: 'POST /reservations errors and database deadlocks',
        xLabel: 'minutes after 12:30',
        unit: 'per minute',
        series: [
          {
            name: 'HTTP 500 on POST /reservations',
            points: [[0, 0], [14, 0], [15, 6], [16, 0], [29, 0], [30, 11], [31, 0], [44, 0], [45, 15], [46, 0], [59, 0], [60, 9], [61, 0], [74, 0], [75, 18], [76, 0], [89, 0], [90, 14], [91, 0], [104, 0], [105, 12], [106, 0], [110, 0]],
          },
          {
            name: 'pg_stat_database.deadlocks (increase)',
            points: [[0, 0], [14, 0], [15, 7], [16, 0], [29, 0], [30, 13], [31, 0], [44, 0], [45, 17], [46, 0], [59, 0], [60, 9], [61, 0], [74, 0], [75, 21], [76, 0], [89, 0], [90, 16], [91, 0], [104, 0], [105, 14], [106, 0], [110, 0]],
          },
        ],
      },
    },
    {
      category: 'logs',
      caption: 'inventory-service application log for the request thread of one failed reservation.',
      exhibit: {
        id: 'app-log',
        kind: 'code',
        language: 'plaintext',
        title: 'inventory-service log, pod inventory-service-7b9d4f-c8w5n',
        code: code`
          14:15:07.389 WARN  [http-nio-8080-exec-17] o.h.engine.jdbc.spi.SqlExceptionHelper : SQL Error: 0, SQLState: 40P01
          14:15:07.389 ERROR [http-nio-8080-exec-17] o.h.engine.jdbc.spi.SqlExceptionHelper : ERROR: deadlock detected
            Detail: Process 48211 waits for ShareLock on transaction 918273645; blocked by process 48877.
          Process 48877 waits for ShareLock on transaction 918273702; blocked by process 48211.
            Hint: See server log for query details.
            Where: while updating tuple (812,14) in relation "stock_level"
          14:15:07.392 ERROR [http-nio-8080-exec-17] c.k.inventory.api.ReservationController : POST /reservations failed for order ord-55120931
            org.springframework.dao.CannotAcquireLockException: could not execute statement [ERROR: deadlock detected
            Detail: Process 48211 waits for ShareLock on transaction 918273645; blocked by process 48877.
          Process 48877 waits for ShareLock on transaction 918273702; blocked by process 48211.
            Hint: See server log for query details.
            Where: while updating tuple (812,14) in relation "stock_level"] [update stock_level set reserved = reserved + ?, updated_at = now() where sku_id = ? and on_hand - reserved >= ?]; SQL [update stock_level set reserved = reserved + ?, updated_at = now() where sku_id = ? and on_hand - reserved >= ?]
            Caused by: org.hibernate.exception.LockAcquisitionException: could not execute statement [ERROR: deadlock detected ...]
            Caused by: org.postgresql.util.PSQLException: ERROR: deadlock detected
        `,
      },
    },
    {
      category: 'logs',
      caption: 'PostgreSQL server log between 14:15:06 and 14:15:12 (log_line_prefix is "%m [%p] %q%u@%d ").',
      exhibit: {
        id: 'pg-log',
        kind: 'code',
        language: 'plaintext',
        title: 'postgresql.log',
        code: code`
          2026-11-18 14:15:06.612 UTC [48302] inventory_app@inventory LOG:  process 48302 still waiting for ShareLock on transaction 918273645 after 1000.078 ms
          2026-11-18 14:15:06.612 UTC [48302] inventory_app@inventory DETAIL:  Process holding the lock: 48877. Wait queue: 48302.
          2026-11-18 14:15:06.612 UTC [48302] inventory_app@inventory CONTEXT:  while updating tuple (640,31) in relation "stock_level"
          2026-11-18 14:15:06.612 UTC [48302] inventory_app@inventory STATEMENT:  update stock_level set reserved = reserved + $1, updated_at = now() where sku_id = $2 and on_hand - reserved >= $3
          2026-11-18 14:15:07.386 UTC [48211] inventory_app@inventory ERROR:  deadlock detected
          2026-11-18 14:15:07.386 UTC [48211] inventory_app@inventory DETAIL:  Process 48211 waits for ShareLock on transaction 918273645; blocked by process 48877.
          	Process 48877 waits for ShareLock on transaction 918273702; blocked by process 48211.
          	Process 48211: update stock_level set reserved = reserved + $1, updated_at = now() where sku_id = $2 and on_hand - reserved >= $3
          	Process 48877: update stock_level set on_hand = on_hand + $1, updated_at = now() where sku_id = $2
          2026-11-18 14:15:07.386 UTC [48211] inventory_app@inventory HINT:  See server log for query details.
          2026-11-18 14:15:07.386 UTC [48211] inventory_app@inventory CONTEXT:  while updating tuple (812,14) in relation "stock_level"
          2026-11-18 14:15:07.386 UTC [48211] inventory_app@inventory STATEMENT:  update stock_level set reserved = reserved + $1, updated_at = now() where sku_id = $2 and on_hand - reserved >= $3
          2026-11-18 14:15:08.902 UTC [48302] inventory_app@inventory LOG:  process 48302 acquired ShareLock on transaction 918273645 after 3290.412 ms
          2026-11-18 14:15:08.902 UTC [48302] inventory_app@inventory CONTEXT:  while updating tuple (640,31) in relation "stock_level"
          2026-11-18 14:15:08.902 UTC [48302] inventory_app@inventory STATEMENT:  update stock_level set reserved = reserved + $1, updated_at = now() where sku_id = $2 and on_hand - reserved >= $3
          2026-11-18 14:15:10.310 UTC [48419] inventory_app@inventory LOG:  process 48419 still waiting for ShareLock on transaction 918273811 after 1000.094 ms
          2026-11-18 14:15:10.310 UTC [48419] inventory_app@inventory DETAIL:  Process holding the lock: 48877. Wait queue: 48419.
          2026-11-18 14:15:10.310 UTC [48419] inventory_app@inventory CONTEXT:  while updating tuple (1507,3) in relation "stock_level"
          2026-11-18 14:15:10.310 UTC [48419] inventory_app@inventory STATEMENT:  update stock_level set reserved = reserved + $1, updated_at = now() where sku_id = $2 and on_hand - reserved >= $3
          2026-11-18 14:15:11.904 UTC [48877] inventory_app@inventory ERROR:  deadlock detected
          2026-11-18 14:15:11.904 UTC [48877] inventory_app@inventory DETAIL:  Process 48877 waits for ShareLock on transaction 918273866; blocked by process 48419.
          	Process 48419 waits for ShareLock on transaction 918273811; blocked by process 48877.
          	Process 48877: update stock_level set on_hand = on_hand + $1, updated_at = now() where sku_id = $2
          	Process 48419: update stock_level set reserved = reserved + $1, updated_at = now() where sku_id = $2 and on_hand - reserved >= $3
          2026-11-18 14:15:11.904 UTC [48877] inventory_app@inventory HINT:  See server log for query details.
          2026-11-18 14:15:11.904 UTC [48877] inventory_app@inventory CONTEXT:  while updating tuple (233,7) in relation "stock_level"
          2026-11-18 14:15:11.904 UTC [48877] inventory_app@inventory STATEMENT:  update stock_level set on_hand = on_hand + $1, updated_at = now() where sku_id = $2

          $ grep -c "ERROR:  deadlock detected" postgresql-2026-11-18.log
          97
          $ grep -A4 "ERROR:  deadlock detected" postgresql-2026-11-18.log | grep -c "set on_hand = on_hand"
          97
          $ grep -A4 "ERROR:  deadlock detected" postgresql-2026-11-18.log | grep -c "set reserved = reserved"
          97
        `,
      },
    },
    {
      category: 'db-metrics',
      caption: 'Sessions of inventory_app that were waiting for a lock at 14:15:07.1, from a script that joined pg_stat_activity, pg_locks and pg_blocking_pids() once per second during the burst.',
      exhibit: {
        id: 'pg-activity',
        kind: 'table',
        title: 'pg_stat_activity and pg_locks, snapshot at 14:15:07.1',
        columns: ['pid', 'state', 'wait_event_type / wait_event', 'xact_start', 'Ungranted lock (pg_locks)', 'pg_blocking_pids', 'query'],
        rows: [
          [48877, 'active', 'Lock / transactionid', '14:15:02.300', 'ShareLock on transactionid 918273702', '{48211}', 'update stock_level set on_hand = on_hand + $1, … where sku_id = $2'],
          [48211, 'active', 'Lock / transactionid', '14:15:06.380', 'ShareLock on transactionid 918273645', '{48877}', 'update stock_level set reserved = reserved + $1, … where sku_id = $2 and …'],
          [48302, 'active', 'Lock / transactionid', '14:15:05.604', 'ShareLock on transactionid 918273645', '{48877}', 'update stock_level set reserved = reserved + $1, … where sku_id = $2 and …'],
          [48533, 'active', 'Lock / transactionid', '14:15:06.713', 'ShareLock on transactionid 918273645', '{48877}', 'update stock_level set reserved = reserved + $1, … where sku_id = $2 and …'],
        ],
        caption: 'According to the application trace of the session behind pid 48877, its transaction (open since 14:15:02.300) had executed 1,911 UPDATE statements on stock_level by this time. The other three transactions had executed between 1 and 3.',
      },
    },
    {
      category: 'code',
      caption: 'The reservation path of inventory-service, unchanged since version 3.2.',
      exhibit: {
        id: 'online-code',
        kind: 'code',
        language: 'java',
        title: 'StockLevelRepository.java, StockService.java',
        code: code`
          public interface StockLevelRepository extends JpaRepository<StockLevel, Long> {

              @Modifying
              @Query(nativeQuery = true, value = """
                      update stock_level set reserved = reserved + :qty, updated_at = now()
                      where sku_id = :sku and on_hand - reserved >= :qty""")
              int reserve(@Param("sku") long skuId, @Param("qty") int quantity);

              @Modifying
              @Query(nativeQuery = true, value = """
                      update stock_level set on_hand = on_hand + :qty, updated_at = now()
                      where sku_id = :sku""")
              int receive(@Param("sku") long skuId, @Param("qty") int quantity);     // added in 3.9.0
          }

          // StockService.java
          @Transactional
          public Reservation reserve(ReserveStockCommand cmd) {
              List<OrderLine> lines = cmd.lines().stream()
                      .sorted(Comparator.comparingLong(OrderLine::skuId))
                      .toList();
              for (OrderLine line : lines) {
                  if (stock.reserve(line.skuId(), line.quantity()) == 0) {
                      throw new InsufficientStockException(line.skuId());
                  }
              }
              return reservations.save(Reservation.of(cmd.orderId(), lines));
          }
        `,
      },
    },
    {
      category: 'code',
      caption: 'The delivery import added in version 3.9.0.',
      exhibit: {
        id: 'batch-code',
        kind: 'code',
        language: 'java',
        title: 'DeliveryImportJob.java, DeliveryApplier.java (new in 3.9.0)',
        code: code`
          @Component
          public class DeliveryImportJob {

              @Scheduled(cron = "0 0/15 * * * *")
              @SchedulerLock(name = "delivery-import")        // runs on one pod at a time
              public void run() {
                  for (DeliveryFile file : files.findUnprocessed()) {
                      try {
                          applier.apply(file);
                      } catch (DataAccessException e) {
                          log.warn("Delivery file {} not applied, will be picked up by the next run", file.name(), e);
                      }
                  }
              }
          }

          @Component
          public class DeliveryApplier {

              @Transactional
              public void apply(DeliveryFile file) {
                  // a file has 1,500 to 3,000 rows, in the order the supplier packed the pallets
                  for (DeliveryRow row : file.rows()) {
                      stock.receive(row.skuId(), row.quantity());
                  }
                  files.markProcessed(file.id());
              }
          }
        `,
      },
    },
    {
      category: 'deploys',
      caption: 'Deployments and infrastructure changes in the last three days.',
      exhibit: {
        id: 'deploy-history',
        kind: 'deploys',
        title: 'Change history',
        entries: [
          { at: 'Mon 10:15', service: 'inventory-service', version: '3.8.4', summary: 'Stock report: CSV export' },
          { at: 'Tue 22:00', service: 'postgresql', version: '16.4', summary: 'Minor version update from 16.3 in the maintenance window' },
          { at: 'Wed 09:30', service: 'checkout-service', version: '12.1.0', summary: 'Address validation for two new countries' },
          { at: 'Wed 12:38', service: 'inventory-service', version: '3.9.0', summary: 'Supplier deliveries: import delivery files every 15 minutes and add received quantities to stock (replaces the manual nightly import)' },
        ],
      },
    },
    {
      category: 'traces',
      caption: 'Trace of the failed reservation for order ord-55120931.',
      exhibit: {
        id: 'trace-reserve',
        kind: 'trace',
        title: 'Trace 2c9e…f04, POST /reservations, started 14:15:06.376, 1,018 ms, HTTP 500',
        spans: [
          { id: 'root', service: 'inventory-service', op: 'POST /reservations', startMs: 0, durMs: 1018, error: true },
          { id: 'tx', parent: 'root', service: 'inventory-service', op: 'StockService.reserve (transaction)', startMs: 3, durMs: 1010, error: true },
          { id: 'u1', parent: 'tx', service: 'postgresql', op: 'UPDATE stock_level (sku_id 10482)', startMs: 6, durMs: 2 },
          { id: 'u2', parent: 'tx', service: 'postgresql', op: 'UPDATE stock_level (sku_id 77315)', startMs: 9, durMs: 1001, error: true },
          { id: 'rb', parent: 'tx', service: 'postgresql', op: 'ROLLBACK', startMs: 1011, durMs: 1 },
        ],
      },
    },
    {
      category: 'config',
      caption: 'Lock-related settings, the definition of the table and the deadlock counter, queried at 14:20.',
      exhibit: {
        id: 'pg-config',
        kind: 'code',
        language: 'sql',
        title: 'psql: settings and table definition',
        code: code`
          inventory=> SELECT name, setting, unit FROM pg_settings
                      WHERE name IN ('deadlock_timeout', 'lock_timeout', 'log_lock_waits', 'default_transaction_isolation');
                       name              |    setting     | unit
          -------------------------------+----------------+------
           deadlock_timeout              | 1000           | ms
           default_transaction_isolation | read committed |
           lock_timeout                  | 0              | ms
           log_lock_waits                | on             |
          (4 rows)

          inventory=> \d stock_level
                                 Table "public.stock_level"
             Column   |           Type           | Collation | Nullable | Default
          ------------+--------------------------+-----------+----------+---------
           sku_id     | bigint                   |           | not null |
           on_hand    | integer                  |           | not null |
           reserved   | integer                  |           | not null | 0
           updated_at | timestamp with time zone |           | not null | now()
          Indexes:
              "stock_level_pkey" PRIMARY KEY, btree (sku_id)
          Check constraints:
              "stock_level_reserved_check" CHECK (reserved >= 0 AND reserved <= on_hand)

          inventory=> SELECT deadlocks, stats_reset FROM pg_stat_database WHERE datname = 'inventory';
           deadlocks |          stats_reset
          -----------+-------------------------------
                  97 | 2026-09-02 06:14:11.530218+00
          (1 row)
        `,
      },
    },
    {
      category: 'resources',
      caption: 'CPU of the PostgreSQL primary and the number of active sessions of inventory_app.',
      exhibit: {
        id: 'db-resources',
        kind: 'series',
        title: 'PostgreSQL primary: CPU and active sessions',
        xLabel: 'minutes after 12:30',
        unit: '% CPU / sessions',
        series: [
          { name: 'CPU (%)', points: [[0, 31], [14, 30], [15, 37], [16, 31], [30, 38], [31, 30], [45, 39], [46, 31], [60, 36], [61, 30], [75, 40], [76, 31], [90, 38], [91, 30], [105, 37], [106, 31], [110, 30]] },
          { name: 'active sessions (maximum in the minute)', points: [[0, 8], [14, 9], [15, 24], [16, 9], [30, 27], [31, 8], [45, 31], [46, 9], [60, 23], [61, 8], [75, 34], [76, 9], [90, 29], [91, 8], [105, 27], [106, 9], [110, 8]] },
        ],
      },
    },
  ],

  initialEvidence: ['error-series', 'app-log'],
  budgetMinutes: 30,

  steps: [
    {
      id: 'pg-log',
      label: 'Read the PostgreSQL server log around one of the deadlocks',
      costMinutes: 4,
      reveals: ['pg-log'],
      value: 'key',
      rationale: 'The client only receives "See server log for query details". The server log names both statements of each cycle, and that is the decisive fact: every one of the 97 deadlocks pairs a `reserved = reserved + $1` update with an `on_hand = on_hand + $1` update. Reservations never deadlock with each other.',
    },
    {
      id: 'deploys',
      label: 'Review recent changes and compare them with the timing of the bursts',
      costMinutes: 2,
      reveals: ['deploy-history'],
      value: 'key',
      rationale: 'The bursts fall on minutes 0, 15, 30 and 45, starting seven minutes after a release that introduced a job running every 15 minutes. That explains the rhythm and tells you which second code path to read. It also clears the database update of Tuesday night, which was followed by more than 14 quiet hours.',
    },
    {
      id: 'read-code',
      label: 'Read both code paths that update stock_level',
      costMinutes: 6,
      reveals: ['online-code', 'batch-code'],
      value: 'key',
      rationale: 'Shows why cycles form. A reservation locks its rows in ascending `sku_id` order; the import locks rows in the order of the supplier\'s file and keeps every lock until the whole file is committed. For any two SKUs the two paths can take the locks in opposite orders.',
    },
    {
      id: 'pg-activity',
      label: 'Sample pg_stat_activity and pg_locks once per second during the next burst',
      costMinutes: 5,
      reveals: ['pg-activity'],
      value: 'supporting',
      rationale: 'Catches a cycle in the act: two sessions blocking each other, plus reservations queued behind one session that has updated 1,911 rows in an open transaction. It shows the scale of the lock footprint, which the log does not, but you have to wait for the next quarter hour to get it.',
    },
    {
      id: 'trace',
      label: 'Open the trace of a failed reservation',
      costMinutes: 3,
      reveals: ['trace-reserve'],
      value: 'supporting',
      rationale: 'Shows the victim\'s view: the first update takes 2 ms, the second waits almost exactly one second and fails. The one second is `deadlock_timeout`, the delay before PostgreSQL checks for a cycle. It tells you nothing about the other participant.',
    },
    {
      id: 'pg-config',
      label: 'Check lock-related database settings and the table definition',
      costMinutes: 4,
      reveals: ['pg-config'],
      value: 'low',
      rationale: 'Everything is at its default and the table has the obvious primary key. It rules out an exotic isolation level and a missing index, and the counter confirms that all 97 deadlocks since September happened today, but none of the settings is the cause, and looking at them invites tuning them.',
    },
    {
      id: 'db-resources',
      label: 'Look at database CPU, sessions and I/O',
      costMinutes: 4,
      reveals: ['db-resources'],
      value: 'low',
      rationale: 'The database is far from saturated; the session spikes are transactions waiting for locks, a symptom that the error graph had already located in time. A deadlock is a logical conflict and does not show up as resource pressure.',
    },
    {
      id: 'raise-timeout',
      label: 'Raise deadlock_timeout to 5 s as the database administrator suggests and watch the next run',
      costMinutes: 8,
      reveals: [],
      value: 'misleading',
      rationale: 'The setting is the wait before PostgreSQL looks for a cycle, not a time allowance for transactions. A cycle never resolves by waiting, so the same transactions are aborted after 5 seconds instead of 1, holding connections and row locks five times longer. You also spend most of a quarter hour waiting for the next run.',
    },
    {
      id: 'explain',
      label: 'Run EXPLAIN ANALYZE on both UPDATE statements to look for a slow plan or missing index',
      costMinutes: 5,
      reveals: [],
      value: 'misleading',
      rationale: 'Both statements address one row through the primary key and take a fraction of a millisecond when they do not have to wait. The idea that a bad plan "locks too many rows" comes from databases with lock escalation; PostgreSQL locks exactly the rows it updates.',
    },
  ],

  hypotheses: [
    {
      id: 'lock-order',
      statement:
        'The new delivery import and the reservation path update overlapping rows of stock_level in different orders within multi-row transactions, so pairs of transactions wait for each other in a cycle.',
      verdict: 'root',
      why: 'All 97 deadlock reports consist of one reservation update and one import update. Reservations lock rows in ascending `sku_id` order; the import locks them in file order. In the traced case the reservation held SKU 10482 and waited for 77315, which the import had already updated, while the import then reached 10482. The deadlock counter was zero from 2 September until the first import run at 12:45.',
    },
    {
      id: 'long-batch-tx',
      statement: 'The import applies a whole file of up to 3,000 rows in one transaction and so holds thousands of row locks for several seconds.',
      verdict: 'contributing',
      why: 'True, and it makes collisions frequent: at 14:15:07 one import transaction had 1,911 rows locked while reservations arrived at 35 per second. It is not the cause. With a consistent order the long transaction would only make reservations wait; with inconsistent order even two-row transactions deadlock, just less often.',
    },
    {
      id: 'online-self-deadlock',
      statement: 'Concurrent reservations for orders that share SKUs deadlock with each other under load.',
      verdict: 'wrong',
      why: 'The reservation path sorts its lines by `sku_id`, so two reservations always request shared rows in the same order and can only queue. No deadlock report contains two reservation statements, and there was not a single deadlock in the weeks before today at the same traffic.',
    },
    {
      id: 'isolation-level',
      statement: 'The transaction isolation level is too strict, and a lower level would avoid the conflicts.',
      verdict: 'wrong',
      why: 'The database runs at READ COMMITTED, the lowest level PostgreSQL implements (READ UNCOMMITTED is treated the same). The error is 40P01, a deadlock, not 40001, a serialization failure. Row locks taken by UPDATE are the same at every isolation level.',
    },
    {
      id: 'lock-timeout-misread',
      statement: 'During the import the database is slow, lock waits exceed deadlock_timeout, and PostgreSQL aborts transactions that would have finished with more time.',
      verdict: 'wrong',
      why: '`deadlock_timeout` only decides when the check for a cycle runs. A transaction that is merely waiting is logged as "still waiting" and continues: process 48302 waited 3.3 seconds and then acquired its lock. Transactions are aborted only when the check finds a cycle, and every report shows one.',
    },
    {
      id: 'missing-index',
      statement: 'The UPDATE statements scan or lock more rows than they change because an index is missing.',
      verdict: 'wrong',
      why: 'Both statements select one row by the primary key `sku_id`. PostgreSQL has no lock escalation and takes row locks only on rows it actually updates, as the report\'s "while updating tuple (812,14)" shows.',
    },
  ],

  mitigations: [
    {
      id: 'disable-import',
      text: 'Disable the delivery import job by configuration (or roll back to 3.8.4) and import deliveries manually at night as before',
      effect: 'resolves',
      why: 'Without the second code path there is nothing for reservations to form a cycle with, and the deadlock rate returns to zero at the next quarter hour. Received stock becomes sellable only the next morning again, which the business lived with until today.',
    },
    {
      id: 'retry-reservations',
      text: 'Ship a hotfix that retries a reservation once or twice when it fails with SQLSTATE 40P01',
      effect: 'reduces',
      why: 'The retried transaction usually succeeds, so most customers no longer see an error. Each of them still waits the extra second, import files that lose a deadlock are still rolled back and deferred by 15 minutes, and the lock conflict itself is untouched.',
    },
    {
      id: 'night-schedule',
      text: 'Change the job schedule so that it runs only at 03:00',
      effect: 'reduces',
      why: 'At night there are few reservations to collide with, so deadlocks become rare rather than impossible. It gives up the purpose of the feature and leaves the defect in place for the next campaign with night traffic.',
    },
    {
      id: 'raise-deadlock-timeout',
      text: 'Raise deadlock_timeout from 1 s to 10 s',
      effect: 'harmful',
      why: 'The same cycles form and are broken ten seconds later instead of one. Until then both transactions keep their connections and their row locks, more reservations queue behind them, and checkout requests start to time out.',
    },
    {
      id: 'read-uncommitted',
      text: 'Run the reservation transactions at READ UNCOMMITTED',
      effect: 'neutral',
      why: 'PostgreSQL treats READ UNCOMMITTED as READ COMMITTED, which is what the service already uses, and writers lock rows in the same way at any level.',
    },
    {
      id: 'restart-pods',
      text: 'Restart the inventory-service pods',
      effect: 'neutral',
      why: 'No state in the application is involved. The job runs again at the next quarter hour on whichever pod obtains the scheduler lock.',
    },
  ],

  fixes: [
    {
      id: 'consistent-order',
      text: 'Make every transaction that updates several stock_level rows take them in ascending sku_id order: sort the delivery rows before applying them, and put the rule into one shared component',
      quality: 'root',
      why: 'A cycle needs two transactions that acquire the same locks in different orders. With one global order a transaction can wait for another, but the other can never wait back. Sorting the file rows costs nothing, since their order has no business meaning. An alternative with the same effect is to lock all needed rows first with `SELECT … ORDER BY sku_id FOR NO KEY UPDATE`.',
    },
    {
      id: 'bounded-retry',
      text: 'Retry the whole transaction a bounded number of times, with jitter, on SQLSTATE 40P01 and 40001 in both paths',
      quality: 'defense',
      why: 'PostgreSQL documents deadlocks as something applications should be prepared to retry, and future code paths may again break the ordering rule. The retry must re-run the complete transaction, be limited, and sit outside the `@Transactional` boundary. As the only measure it would hide a growing problem behind extra latency.',
    },
    {
      id: 'chunk-batch',
      text: 'Apply delivery files in sorted chunks of about 100 rows, one transaction per chunk, with a per-file progress marker so that a retry does not add quantities twice',
      quality: 'defense',
      why: 'Shortens how long reservations wait behind the import from seconds to milliseconds and limits the work lost when a chunk fails. The progress marker matters: without it a partly applied file would be double-counted when it is picked up again.',
    },
    {
      id: 'monitor-and-test',
      text: 'Alert on any increase of pg_stat_database.deadlocks and add an integration test that runs imports and reservations concurrently on overlapping SKUs',
      quality: 'defense',
      why: 'A counter that had been zero for months and jumped at 12:45 could have paged within a minute. The concurrency test would have failed before release, and it protects the ordering rule against the next feature that writes to this table.',
    },
    {
      id: 'tune-deadlock-timeout',
      text: 'Keep the code and set deadlock_timeout permanently to 5 s',
      quality: 'cosmetic',
      why: 'It changes how quickly a deadlock is reported, not whether it occurs. The only effect customers notice is that failing reservations take longer to fail.',
    },
    {
      id: 'table-lock',
      text: 'Have the import take `LOCK TABLE stock_level IN EXCLUSIVE MODE` at the start of each file',
      quality: 'harmful',
      why: 'Deadlocks disappear because no reservation can run at all while a file is applied: every checkout blocks for the several seconds each file takes, at 35 requests per second, four times an hour. It replaces a 0.6% error burst with a recurring outage of the reservation path.',
    },
  ],

  notesRubric: [
    { id: 'mechanism', text: 'Explains the cycle: two multi-row transactions acquire the same row locks in opposite orders (ascending sku_id versus file order)', weight: 3, level: 'must' },
    { id: 'evidence', text: 'Uses the server log: both statements of each deadlock, one from each code path, in all 97 reports', weight: 2, level: 'must' },
    { id: 'timing', text: 'Connects the 15-minute rhythm and the start at 12:45 with the scheduled job introduced by 3.9.0', weight: 2, level: 'must' },
    { id: 'deadlock-timeout', text: 'States what deadlock_timeout does and why raising it cannot help', weight: 2, level: 'senior' },
    { id: 'trigger-vs-cause', text: 'Separates the long batch transaction (amplifier) from inconsistent lock ordering (cause)', weight: 2, level: 'senior' },
    { id: 'fix-and-defence', text: 'Proposes consistent ordering as the fix and bounded retry as a defence, and explains why retry alone is insufficient', weight: 2, level: 'senior' },
    { id: 'batch-victim', text: 'Notices that the import is sometimes the victim and considers what a rolled-back or partly applied file means for stock correctness', weight: 1, level: 'staff' },
  ],

  debrief: {
    narrative:
      'For years only one code path wrote several `stock_level` rows in one transaction: a reservation, which someone had the foresight to make sort its lines by `sku_id`. Two reservations that share SKUs therefore request them in the same order and at worst queue behind each other.\n\nVersion 3.9.0 added a second path. Every 15 minutes the delivery import applies each supplier file in one transaction, updating up to 3,000 rows in the order of the file and holding every row lock until commit. Now take a reservation for SKUs 10482 and 77315 and an import that has already updated 77315 and has 10482 further down its file. The reservation locks 10482 and waits for 77315. The import reaches 10482 and waits for the reservation. Neither can proceed.\n\nPostgreSQL does not look for cycles immediately. A waiting backend sleeps for `deadlock_timeout` (one second), then checks; if it finds a cycle it aborts its own transaction with SQLSTATE 40P01. That is why each failed reservation took almost exactly one second, and why the import was sometimes the victim instead: when a reservation had been waiting for more than a second before the import closed the cycle, the import\'s own check found it. The "ShareLock on transaction" in the report is how a row-lock wait appears in PostgreSQL: the waiter waits for the transaction that updated the row to finish.\n\nThe application only sees one side of the cycle and the hint to look at the server log. The server log shows both statements, and in all 97 reports they come from the two different paths. The fix is one line: sort the delivery rows by `sku_id`.',
    idealPath: ['deploys', 'pg-log', 'read-code', 'pg-activity'],
    prevention:
      '- Establish one lock order per table (usually ascending primary key) for every transaction that touches more than one row, and implement it in one place that all writers use.\n- Review new batch jobs as concurrent writers: which rows, in which order, for how long, and against which online paths.\n- Keep batch transactions short and idempotent: sorted chunks with a progress marker.\n- Wrap transactional operations in a bounded retry for 40P01 and 40001, outside the transaction boundary.\n- Alert on the deadlock counter and keep `log_lock_waits` on; test concurrent writers together before release.',
    interviewAngle:
      'Interviewers ask "how do you debug a deadlock?" to see whether you know where the information is and what a deadlock needs in order to exist. Strong answers go to the database server log for both statements, map them to code paths, and state the cycle concretely with two rows. They explain `deadlock_timeout` correctly, reject isolation-level and index theories with reasons, and present ordering as the cure with retry as the safety net, in that order. Staff-level answers add the batch design: chunking, idempotent re-runs, and how to make the ordering rule hard to break for the next engineer.',
  },

  references: [
    { title: 'PostgreSQL documentation: Explicit Locking (section 13.3.4, Deadlocks)', url: 'https://www.postgresql.org/docs/current/explicit-locking.html', kind: 'official' },
    { title: 'PostgreSQL documentation: Lock Management (deadlock_timeout, lock_timeout)', url: 'https://www.postgresql.org/docs/current/runtime-config-locks.html', kind: 'official' },
    { title: 'PostgreSQL documentation: Appendix A, PostgreSQL Error Codes (40P01 deadlock_detected)', url: 'https://www.postgresql.org/docs/current/errcodes-appendix.html', kind: 'official' },
    { title: 'Martin Kleppmann, Designing Data-Intensive Applications', kind: 'book', locator: 'Chapter 7, "Transactions": weak isolation levels, two-phase locking and deadlocks' },
  ],
  review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
})
