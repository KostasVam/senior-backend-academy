import { code, defineQuestions } from '@/content/define'

export default defineQuestions('databases', 'indexing-plans', [
  {
    id: 'databases-plans-009',
    tags: ['diagnostics-reading', 'explain-analyze', 'row-estimates', 'statistics', 'nested-loop', 'bulk-load', 'postgresql'],
    difficulty: 'intermediate',
    format: 'execution-plan',
    interaction: 'single',
    title: 'A join that was fast yesterday and now takes six seconds',
    prompt:
      'PostgreSQL 16. A nightly job backfilled 1,843,200 historical orders with `created_at` between 2026-12-01 and 2026-12-06 using `COPY`; it finished four minutes ago. The dashboard query below used to take milliseconds for a one-day window and now runs for six seconds. No index was added or dropped. Autovacuum is enabled with default settings.\n\nWhich change addresses the cause shown in the exhibits?',
    exhibits: [
      {
        id: 'query',
        kind: 'code',
        language: 'sql',
        title: 'Query',
        code: code`
          SELECT o.id, o.total, c.name
          FROM orders o
          JOIN customer c ON c.id = o.customer_id
          WHERE o.created_at >= '2026-12-01 00:00:00+00';
        `,
      },
      {
        id: 'plan',
        kind: 'code',
        language: 'plaintext',
        title: 'EXPLAIN (ANALYZE, BUFFERS)',
        code: code`
          Nested Loop  (cost=0.85..16.90 rows=1 width=44) (actual time=0.061..6401.870 rows=1843200 loops=1)
            Buffers: shared hit=7327811 read=11204
            ->  Index Scan using orders_created_at_idx on orders o  (cost=0.43..8.45 rows=1 width=24) (actual time=0.031..806.442 rows=1843200 loops=1)
                  Index Cond: (created_at >= '2026-12-01 00:00:00+00'::timestamp with time zone)
                  Buffers: shared hit=1798211 read=11204
            ->  Index Scan using customer_pkey on customer c  (cost=0.42..8.44 rows=1 width=28) (actual time=0.003..0.003 rows=1 loops=1843200)
                  Index Cond: (id = o.customer_id)
                  Buffers: shared hit=5529600
          Planning Time: 0.312 ms
          Execution Time: 6450.115 ms
        `,
      },
      {
        id: 'stats',
        kind: 'table',
        title: 'Statistics of orders',
        columns: ['Source', 'Value'],
        rows: [
          ['pg_stat_user_tables.n_live_tup', '3,943,200'],
          ['pg_stat_user_tables.n_mod_since_analyze', '1,843,200'],
          ['pg_stat_user_tables.last_autoanalyze', '2026-11-27 04:12 UTC'],
          ['pg_stats.histogram_bounds for created_at, last bound', '2026-11-26 23:41:07+00'],
        ],
      },
    ],
    options: [
      {
        id: 'analyze',
        text: 'Run `ANALYZE orders` now, and add an `ANALYZE` to the load job. The planner has no statistics for the loaded range and assumes almost no rows qualify.',
        rationale:
          'Correct. The estimate is `rows=1` for the outer scan and the actual count is 1,843,200. The last histogram bound is 2026-11-26, before the requested range, so the planner expects the range to be empty. With correct counts it would choose a hash join, not 1.8 million index probes.',
      },
      {
        id: 'disable-nestloop',
        text: 'Set `enable_nestloop = off` in the application\'s connection settings so that the planner stops choosing nested loops.',
        rationale:
          'A nested loop is the right plan for one expected row, and a bad one for 1.8 million. Disabling the method for every query is a blunt workaround, and the next stale-statistics query would still be planned from wrong numbers.',
      },
      {
        id: 'customer-index',
        text: 'Add an index on `orders (customer_id)` so that the join can use it.',
        rationale:
          'The join already uses an index: `customer_pkey` is probed once per order and returns one row in 0.003 ms. The problem is that the probe runs 1,843,200 times, not how each probe is done.',
      },
      {
        id: 'work-mem',
        text: 'Raise `work_mem` so that the join can be done in memory.',
        rationale:
          'Nothing in the plan spills to disk: there is no sort, hash or temp-file I/O. A nested loop does not use `work_mem` for its join, and a larger value would only matter once the planner chooses a hash join.',
      },
      {
        id: 'extended-stats',
        text: 'Create extended statistics on `(created_at, customer_id)`, because the planner underestimates the correlation between the two columns.',
        rationale:
          'The estimate fails on a single column: the requested range lies beyond the last histogram bound. Extended statistics on a pair of columns cannot help until ordinary statistics cover the loaded data, and `n_mod_since_analyze` shows that they do not.',
      },
    ],
    answer: 'analyze',
    explanation:
      'Read the estimates against the actual rows, node by node.\n\n- The outer index scan on `orders` estimates `rows=1` and returns **1,843,200**. That is the first and largest misestimate. It is the whole story, because the nested loop was costed for one outer row and runs the inner scan 1,843,200 times (`loops=1843200`).\n- The inner probe is fine. 0.003 ms per loop times 1,843,200 loops is about 5.5 seconds, which is most of the 6.4 second runtime. The `Buffers` figure of 5,529,600 on the inner scan is 3 pages per probe.\n- The statistics exhibit explains the estimate. `n_mod_since_analyze` is 1,843,200: all the loaded rows are unanalysed. The histogram of `created_at` ends on 2026-11-26, so for a predicate beyond it the planner estimates a selectivity close to zero and clamps the row count to 1.\n\nAfter `ANALYZE orders` the histogram includes December and the estimate is close to 1.8 million rows. The planner will then prefer a hash join (or a merge join) over a nested loop with 1.8 million index probes. Autovacuum would analyse the table eventually (the threshold is 50 plus 10% of the rows), but only after its next cycle, and the query is slow in the meantime.',
    productionImplications:
      'Bulk loads, partition attaches, large backfills and mass deletes are the usual moments at which statistics go stale, and a plan that was right yesterday becomes a nested loop over millions of rows. Run `ANALYZE` on the affected tables as the last step of the job, not as something to leave to autovacuum. Monitor `n_mod_since_analyze` for large tables, and alert on queries whose actual rows exceed the estimate by orders of magnitude (`auto_explain` with `log_analyze` helps). On tables that receive rising timestamps, consider lowering `autovacuum_analyze_scale_factor` for that table so that the newest range is covered quickly.',
    misconceptions: [
      {
        claim: 'Autovacuum keeps statistics current, so analysis after a load is not needed.',
        correction:
          'Autovacuum analyses a table only after a threshold of changes and a wait for its next cycle. Between the load and that analysis, every query on the new data is planned from old statistics.',
      },
      {
        claim: 'A nested loop with an index scan on the inner side is always efficient.',
        correction:
          'Its cost is proportional to the number of outer rows. At one row it is perfect and at 1.8 million it takes seconds, so the row estimate decides whether the plan is good.',
      },
    ],
    modelAnswer:
      'The outer scan estimates one row and returns 1.8 million, and the nested loop runs the inner index probe 1.8 million times, about 3 microseconds each, which is the six seconds. The statistics table explains the estimate: 1.8 million rows modified since the last analyze and a histogram that ends on 26 November, so a predicate from 1 December looks empty to the planner. I would run ANALYZE on orders, which should give a hash join, and make the load job run ANALYZE at the end. Disabling nested loops or adding indexes would not address the estimate.',
    followUps: [
      {
        prompt: 'Why can the estimate be `rows=1` rather than zero, and what other predicates are affected by an out-of-date histogram?',
        difficulty: 'intermediate',
        keyPoints: [
          'The planner never estimates fewer than one row for a scan node; a range outside the histogram gets a selectivity near zero',
          'Any range or equality on a column whose new values lie outside the sampled range or most-common-value list: rising timestamps, sequence ids, new status values',
          'Joins on such columns inherit the error',
        ],
      },
      {
        prompt: 'How would you prevent the same slow plan when the job cannot run ANALYZE inside its transaction window, for example for a partitioned table loaded continuously?',
        difficulty: 'advanced',
        keyPoints: [
          'Per-table `autovacuum_analyze_scale_factor` and threshold so that analysis triggers after a small percentage of changes',
          'On partitioned tables, autovacuum does not analyse the parent; run `ANALYZE` on the parent or the new partition explicitly',
          'A scheduled `ANALYZE` of the hot partition, and monitoring of estimate-versus-actual drift',
        ],
      },
    ],
    prerequisites: ['Reading estimated versus actual rows', 'Planner statistics and histograms', 'Nested loop cost'],
    versions: [
      {
        tech: 'PostgreSQL',
        range: '16 to 18',
        note: 'PostgreSQL 18 adds an `Index Searches` line to index scan nodes and includes buffer counts in `EXPLAIN ANALYZE` by default; the reading of estimates and actual rows is the same.',
      },
    ],
    references: [
      {
        title: 'PostgreSQL 16 documentation: Using EXPLAIN',
        url: 'https://www.postgresql.org/docs/16/using-explain.html',
        kind: 'official',
      },
      {
        title: 'PostgreSQL 16 documentation: Statistics Used by the Planner',
        url: 'https://www.postgresql.org/docs/16/planner-stats.html',
        kind: 'official',
      },
      {
        title: 'PostgreSQL 16 documentation: The Autovacuum Daemon (automatic ANALYZE)',
        url: 'https://www.postgresql.org/docs/16/routine-vacuuming.html#AUTOVACUUM',
        kind: 'official',
      },
    ],
    hints: ['Compare `rows=` with the actual rows on the first scan.', 'Look at the last histogram bound and at `n_mod_since_analyze`.'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'databases-plans-010',
    tags: ['diagnostics-reading', 'explain-analyze', 'type-mismatch', 'implicit-cast', 'jdbc', 'sequential-scan', 'postgresql'],
    difficulty: 'intermediate',
    format: 'execution-plan',
    interaction: 'single',
    title: 'An indexed account lookup that scans forty million rows',
    prompt:
      'PostgreSQL 16, parallel query enabled. The `payment` table has 40 million rows. `account_id` is a `bigint` with a B-tree index. A Spring service looks up one account\'s payments with the JDBC code below, and the lookup takes almost five seconds. The same query typed in `psql` with a literal returns in 1 ms. Statistics are current.\n\nWhich change addresses the cause shown in the exhibits?',
    exhibits: [
      {
        id: 'ddl',
        kind: 'code',
        language: 'sql',
        title: 'Table and index',
        code: code`
          CREATE TABLE payment (
              id          bigint PRIMARY KEY,
              account_id  bigint NOT NULL,
              amount      numeric(12,2) NOT NULL,
              status      text NOT NULL,
              created_at  timestamptz NOT NULL
          );
          CREATE INDEX payment_account_id_idx ON payment (account_id);
        `,
      },
      {
        id: 'java',
        kind: 'code',
        language: 'java',
        title: 'Repository code',
        code: code`
          BigDecimal accountId = new BigDecimal(request.accountId());   // 88123456
          try (PreparedStatement ps = con.prepareStatement(
                  "SELECT id, amount, status FROM payment WHERE account_id = ?")) {
              ps.setBigDecimal(1, accountId);
              try (ResultSet rs = ps.executeQuery()) {
                  ...
              }
          }
        `,
      },
      {
        id: 'plan',
        kind: 'code',
        language: 'plaintext',
        title: 'EXPLAIN (ANALYZE, BUFFERS) as logged by auto_explain for the application query',
        code: code`
          Gather  (cost=1000.00..896033.29 rows=200000 width=36) (actual time=3.214..4790.402 rows=12 loops=1)
            Workers Planned: 2
            Workers Launched: 2
            Buffers: shared hit=24310 read=642390
            ->  Parallel Seq Scan on payment  (cost=0.00..875033.29 rows=83333 width=36) (actual time=2.907..4781.215 rows=4 loops=3)
                  Filter: ((account_id)::numeric = '88123456'::numeric)
                  Rows Removed by Filter: 13333329
                  Buffers: shared hit=24310 read=642390
          Planning Time: 0.187 ms
          Execution Time: 4790.882 ms
        `,
      },
    ],
    options: [
      {
        id: 'bind-long',
        text: 'Bind the value as a `long` with `setLong`, so that the comparison is `bigint = bigint`.',
        rationale:
          'Correct. Casting the parameter in SQL (`account_id = CAST(? AS bigint)`) has the same effect. `setBigDecimal` sends a `numeric` parameter. There is no cross-type `bigint = numeric` operator in the B-tree operator family, so PostgreSQL casts the column to `numeric` for every row: `Filter: ((account_id)::numeric = ...)`. Matching the types lets the index on `account_id` be used.',
      },
      {
        id: 'analyze',
        text: 'Run `ANALYZE payment`, because the planner\'s estimate of 200,000 rows is far from the 12 rows returned.',
        rationale:
          'The estimate is a default guess for a predicate on an expression (a cast) of the column, which has no statistics. Fresh column statistics for `account_id` would not apply to `(account_id)::numeric`, and statistics cannot make an index usable.',
      },
      {
        id: 'more-workers',
        text: 'Increase `max_parallel_workers_per_gather` so that the sequential scan is divided among more parallel workers.',
        rationale:
          'Each additional worker reads a share of the same 666,700 pages. The query would still read the whole table to return 12 rows, at the price of more CPU and I/O for every lookup.',
      },
      {
        id: 'reindex',
        text: 'The index on `account_id` is invalid or bloated, so the planner skips it. Rebuild it with `REINDEX INDEX CONCURRENTLY`.',
        rationale:
          'An unusable index would leave the filter as `account_id = 88123456`. The filter shows `(account_id)::numeric = ...`, so the planner sees a usable index and cannot apply it to the cast.',
      },
      {
        id: 'alter-numeric',
        text: 'Change the column type to `numeric` so that it matches the `BigDecimal` parameter the application sends.',
        rationale:
          'This rewrites a 40-million-row table, makes the key larger and slower to compare, and fixes the symptom for one client only. Other clients that bind a `long` would then face the opposite mismatch.',
      },
    ],
    answer: 'bind-long',
    explanation:
      'The Filter line in the plan is the clue: `((account_id)::numeric = \'88123456\'::numeric)`. The comparison is done in `numeric`, so the planner puts a cast on the **column**. A B-tree index on `account_id` stores `bigint` values in `bigint` order; PostgreSQL cannot search it for a predicate on `(account_id)::numeric`, because the integer operator families have no cross-type operator to `numeric` that would let it compare the stored values directly.\n\nThe parameter is numeric because the code calls `setBigDecimal`, and the PostgreSQL JDBC driver sends it with the `numeric` type. In `psql` the literal `88123456` is an integer constant and the comparison stays in integer types, which is why the manual test is fast.\n\nThe other numbers fit this reading. `Rows Removed by Filter: 13333329` per process, times three processes, is the whole table (40 million minus 12 matches). The estimate of 200,000 rows is the default guess for an equality on an expression without statistics. And `shared hit=24310 read=642390` is 666,700 pages, the size of the table.\n\nThe fix is on the client: bind as `long` (or declare the parameter type), keep the identifier type consistent from the domain model to the column, and avoid `BigDecimal` for ids. An expression index on `(account_id)::numeric` would also work, but it repairs the symptom with a second index.',
    productionImplications:
      'Type mismatches between application types and column types are a quiet source of full scans, and they appear only on production-sized tables. Typical pairs are `bigint` columns with `numeric`/`BigDecimal` or `double` parameters, `varchar` with `nvarchar`-style types in other databases, and `uuid` columns bound as text. Log slow statements with `auto_explain` and read the `Filter` and `Index Cond` lines for casts of the column side. Add an integration test that runs the main queries with `EXPLAIN` against a table large enough to prefer an index, and keep id types consistent across the layers.',
    misconceptions: [
      {
        claim: 'If the column is indexed, any equality on it can use the index.',
        correction:
          'The index can be used only when the comparison is done on the indexed expression in a type that its operator family supports. A cast applied to the column makes the predicate unusable.',
      },
      {
        claim: 'The database converts the parameter, never the column.',
        correction:
          'The planner picks the operator by the types of both sides. With `bigint` and `numeric` the only available equality operator is numeric, so the column side is cast.',
      },
    ],
    modelAnswer:
      'The filter line is the evidence: it compares account_id cast to numeric. The Java code binds a BigDecimal, the driver sends a numeric parameter, and since bigint = numeric has no operator that works on the index, PostgreSQL casts the column in every row and scans all 40 million, which matches the 13.3 million rows removed per worker. In psql the literal is an integer so the index works. I would bind it as a long, or cast the parameter to bigint in the SQL, and keep id types consistent. ANALYZE, more workers or a REINDEX would not change it.',
    followUps: [
      {
        prompt: 'The code cannot change quickly because a shared library binds every id as `BigDecimal`. What can you do in the database, and what does it cost?',
        difficulty: 'advanced',
        keyPoints: [
          'An expression index on `((account_id)::numeric)` makes the predicate indexable, at the cost of a second index to maintain and store',
          'Prefer fixing the binding, and add the expression index only as a bridge',
          'Check with `EXPLAIN` that the expression in the query matches the index definition exactly',
        ],
      },
      {
        prompt: 'The same table is compared with a `timestamp` parameter in another query and the index is still used. Why does that mismatch behave differently?',
        difficulty: 'expert',
        keyPoints: [
          '`timestamp` and `timestamptz` have cross-type comparison operators in the same B-tree operator family, so no cast of the column is needed',
          'Whether a mismatch breaks the index depends on whether such a cross-type operator exists',
          '`EXPLAIN` shows the result: a cast on the column in `Filter` means the index is unusable, a cast on the constant does not',
        ],
      },
    ],
    prerequisites: ['Operator families and indexable predicates', 'JDBC parameter types', 'Reading Filter and Index Cond'],
    versions: [
      {
        tech: 'PostgreSQL',
        range: '16 to 18',
        note: 'The planner and operator family behaviour is unchanged across these releases. PostgreSQL 18 adds `Index Searches` to index scan nodes, which does not apply to this seq scan.',
      },
    ],
    references: [
      {
        title: 'PostgreSQL 16 documentation: Operator Classes and Operator Families',
        url: 'https://www.postgresql.org/docs/16/indexes-opclass.html',
        kind: 'official',
      },
      {
        title: 'PostgreSQL 16 documentation: Type Conversion (Operators)',
        url: 'https://www.postgresql.org/docs/16/typeconv-oper.html',
        kind: 'official',
      },
      {
        title: 'PostgreSQL 16 documentation: Using EXPLAIN',
        url: 'https://www.postgresql.org/docs/16/using-explain.html',
        kind: 'official',
      },
    ],
    hints: ['Read the Filter line carefully: which side of the equality has a cast?', 'Which JDBC setter does the code use, and what type does it send?'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'databases-plans-011',
    tags: ['diagnostics-reading', 'explain-analyze', 'work-mem', 'external-merge', 'hash-batches', 'temp-files', 'postgresql'],
    difficulty: 'advanced',
    format: 'execution-plan',
    interaction: 'multi',
    title: 'Temporary file traffic in a reporting query',
    prompt:
      'PostgreSQL 16 with `work_mem = 4MB`, `hash_mem_multiplier = 2.0` (default) and `max_parallel_workers_per_gather = 0`. A reporting query joins 1.2 million orders to 900,000 customers and sorts the result. `pg_stat_statements` shows large `temp_blks_written` for it. The plan is below.\n\nWhich statements does the plan support? Select all that apply.',
    exhibits: [
      {
        id: 'query',
        kind: 'code',
        language: 'sql',
        title: 'Query',
        code: code`
          SELECT c.region, o.id, o.total
          FROM orders o
          JOIN customer c ON c.id = o.customer_id
          ORDER BY o.total DESC;
        `,
      },
      {
        id: 'plan',
        kind: 'code',
        language: 'plaintext',
        title: 'EXPLAIN (ANALYZE, BUFFERS)',
        code: code`
          Sort  (cost=403415.35..406415.35 rows=1200000 width=40) (actual time=4120.611..4388.204 rows=1200000 loops=1)
            Sort Key: o.total DESC
            Sort Method: external merge  Disk: 61832kB
            Buffers: shared hit=1800 read=70408, temp read=14939 written=14939
            ->  Hash Join  (cost=29417.00..206421.10 rows=1200000 width=40) (actual time=412.310..2860.402 rows=1200000 loops=1)
                  Hash Cond: (o.customer_id = c.id)
                  Buffers: shared hit=1800 read=70408, temp read=7210 written=7210
                  ->  Seq Scan on orders o  (cost=0.00..70213.00 rows=1200000 width=24) (actual time=0.031..1020.552 rows=1200000 loops=1)
                        Buffers: shared hit=1200 read=57013
                  ->  Hash  (cost=14895.00..14895.00 rows=90000 width=24) (actual time=409.802..409.803 rows=900000 loops=1)
                        Buckets: 131072 (originally 131072)  Batches: 8 (originally 1)  Memory Usage: 6340kB
                        Buffers: shared hit=600 read=13395, temp written=3110
                        ->  Seq Scan on customer c  (cost=0.00..14895.00 rows=90000 width=24) (actual time=0.022..198.417 rows=900000 loops=1)
                              Buffers: shared hit=600 read=13395
          Planning Time: 0.402 ms
          Execution Time: 4561.833 ms
        `,
      },
    ],
    options: [
      {
        id: 'sort-spill',
        text: 'The sort spilled to disk, and the temp blocks that belong to the sort itself are the 14,939 on the `Sort` node minus the 7,210 already counted at the `Hash Join` below it.',
        rationale:
          'Correct. The leftover 7,729 blocks, at 8 kB per block, are 61,832 kB, the external merge size. Buffer counts of a node include its children. 14,939 minus 7,210 is 7,729 blocks, and 7,729 times 8 kB is 61,832 kB, exactly the `Disk` figure of the sort.',
      },
      {
        id: 'hash-batches',
        text: 'The hash table did not fit in memory, so the executor split the build side into 8 batches at run time and wrote the rows of the later batches to temporary files.',
        rationale:
          'Correct. `Batches: 8 (originally 1)` shows that the executor had to partition the join at run time, and `temp written=3110` on the `Hash` node shows the inner rows written out. The join node then adds the outer rows that belong to later batches.',
      },
      {
        id: 'set-local',
        text: 'Raising `work_mem` for this query or transaction only, for example with `SET LOCAL work_mem`, is the targeted remedy for both spills.',
        rationale:
          'Correct. The limit applies per sort or hash node and per connection, so a global increase multiplies by every concurrent node. Both spills are bounded by `work_mem` (the hash by `work_mem` times `hash_mem_multiplier`). A reporting role or a transaction-level setting spends memory only where it is needed, instead of reserving it for every connection.',
      },
      {
        id: 'parallel-batches',
        text: '`Batches: 8` shows that the join was executed by 8 parallel workers, each building the hash table for one partition of the customer rows.',
        rationale:
          'Batches are partitions of the join written to temporary files. Parallel query is disabled in this setup, and the plan has no `Gather` node.',
      },
      {
        id: 'memory-over-limit',
        text: 'The hash table used 6,340 kB, which is more than the 4 MB that a hash node may use; that is why it was split into batches.',
        rationale:
          '`Memory Usage` is the peak of the in-memory part, which is one batch, and it is below the 8 MB that the hash node may use (4 MB times the multiplier of 2.0). The split happens because the whole table would not fit, not because one batch exceeded the limit.',
      },
      {
        id: 'shared-buffers',
        text: 'The temp blocks show that `shared_buffers` is too small, so sort runs and hash batches are evicted to disk. Increasing it removes the temporary file traffic.',
        rationale:
          'Temporary file blocks are private working files for sorts and hashes, written outside the shared buffer pool. The `shared` figures (hit and read) are separate, and `shared_buffers` does not govern spills.',
      },
    ],
    answer: ['sort-spill', 'hash-batches', 'set-local'],
    explanation:
      'There are two separate spills in this plan, and the buffer line of each node tells them apart.\n\n**The sort.** `Sort Method: external merge  Disk: 61832kB` states that the sort exceeded `work_mem` and merged runs from temporary files. The `temp read` and `temp written` figures of a node include its children, so the sort\'s own share is the difference: 14,939 minus 7,210 = 7,729 blocks, which at 8 kB per block is 61,832 kB, the same figure as `Disk`.\n\n**The hash join.** The planner expected a build side of 90,000 rows (`rows=90000` on the `Hash` node) and therefore a single batch ("originally 1"). The real count is 900,000, so at run time the executor doubled the number of batches to 8. Only one batch lives in memory at a time (6,340 kB, below the 8 MB limit of 4 MB times `hash_mem_multiplier`); rows that belong to other batches are written to temporary files, for the inner side (3,110 blocks written at the `Hash` node) and for the outer side. Every batch file is read back once, which is the 7,210 blocks read and written at the join.\n\nBoth are controlled by `work_mem`. Setting it for this query or transaction is the sensible remedy. A global value is risky because `work_mem` is the limit per sort or hash node, per connection, so a complex query can use several times its value, and many connections multiply that again. Other options are to reduce the data (select fewer columns, filter earlier) or to let an index provide the order and avoid the sort.',
    productionImplications:
      'Temp-file spills are visible in several places: `EXPLAIN (ANALYZE, BUFFERS)`, `pg_stat_statements` (`temp_blks_read`, `temp_blks_written`), `pg_stat_database.temp_files`, and `log_temp_files` in the server log. Set `log_temp_files` to a sensible threshold, and treat a new spill as a change in data volume or plan. Prefer per-role or per-transaction settings for heavy reports, size `work_mem` against `max_connections` times the number of nodes per query, and watch disk space for temp files on busy reporting hosts. A hash join that was planned for one batch and ran with eight is also a sign that the row estimate for the build side was too low.',
    misconceptions: [
      {
        claim: 'The `Memory Usage` of a Hash node is the size of the whole hash table.',
        correction:
          'With more than one batch it is the memory used by the batch held in memory. The table as a whole is about `Batches` times larger.',
      },
      {
        claim: '`work_mem` is a per-query limit.',
        correction:
          'It is a limit for each sort or hash operation, and hash operations get it multiplied by `hash_mem_multiplier`. A query with several nodes, in many connections, can use many multiples of it.',
      },
    ],
    modelAnswer:
      'There are two spills. The sort is an external merge on disk, 61,832 kB. I can see it in the buffers: the sort reports 14,939 temp blocks and the hash join below it 7,210, and the difference of 7,729 blocks times 8 kB is exactly the disk figure. The hash join also spilled: batches 8 originally 1, with inner rows written at the hash node. Memory usage of 6.3 MB is one batch, below the 8 MB hash limit. The fix is a bigger work_mem for this report only, via SET LOCAL or a role setting, because it is per node and per connection and a global increase multiplies. It is not about parallel workers or shared_buffers.',
    followUps: [
      {
        prompt: 'The same query is run by 40 concurrent sessions with `work_mem = 256MB`. What is the worst-case memory use, and how do you protect the server?',
        difficulty: 'advanced',
        keyPoints: [
          'Two nodes per query at 256 MB (the hash gets more through the multiplier) times 40 sessions is above 20 GB, on top of `shared_buffers`',
          'Use per-role or per-transaction settings, limit concurrency of reporting queries with a pool, and consider `max_parallel_workers_per_gather` interactions, since each worker gets its own `work_mem`',
          'Monitor `temp_files` and out-of-memory kills, and keep the default modest for OLTP sessions',
        ],
      },
      {
        prompt: 'How can you avoid the sort altogether for this report?',
        difficulty: 'advanced',
        keyPoints: [
          'An index that provides the `ORDER BY` order, if the join and filter allow the planner to use it',
          'A `LIMIT` or pagination turns a full sort into a top-N heap sort in memory',
          'Pre-aggregate or materialise the report if it is run repeatedly',
        ],
      },
    ],
    prerequisites: ['work_mem and hash_mem_multiplier', 'Hash join batches', 'Reading BUFFERS output'],
    versions: [
      {
        tech: 'PostgreSQL',
        range: '16 to 18',
        note: '`hash_mem_multiplier` defaults to 2.0 since PostgreSQL 15. In PostgreSQL 18 `EXPLAIN ANALYZE` includes buffer counts without the `BUFFERS` option.',
      },
    ],
    references: [
      {
        title: 'PostgreSQL 16 documentation: Resource Consumption (work_mem, hash_mem_multiplier)',
        url: 'https://www.postgresql.org/docs/16/runtime-config-resource.html',
        kind: 'official',
      },
      {
        title: 'PostgreSQL 16 documentation: Using EXPLAIN',
        url: 'https://www.postgresql.org/docs/16/using-explain.html',
        kind: 'official',
      },
    ],
    hints: ['Subtract the temp figure of the child node from that of its parent.', 'Compare Memory Usage with work_mem times hash_mem_multiplier.'],
    estimatedSeconds: 210,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', fingerprint: 'af575c7a3a78b988', limitations: 'Options reworded to remove answer cues on 2026-12-07; the reworded options were checked against PostgreSQL 16 documentation, runtime-config-resource (work_mem, hash_mem_multiplier) and the exhibit arithmetic.' },
  },
  {
    id: 'databases-plans-012',
    tags: ['diagnostics-reading', 'explain-analyze', 'index-only-scan', 'visibility-map', 'vacuum', 'long-transaction', 'postgresql'],
    difficulty: 'advanced',
    format: 'sql-analysis',
    interaction: 'single',
    title: 'Autovacuum keeps running but the heap fetches stay',
    prompt:
      'PostgreSQL 16. `order_item` is updated frequently (status changes), and a lookup that used to be served almost entirely from the covering index `order_item_order_idx` now visits the table for every row. It is 09:50 UTC. Autovacuum is enabled and vacuumed `order_item` at 09:41, as the verbose output shows. A colleague proposes tuning autovacuum to run more often.\n\nWhat do the exhibits show, and what should be done?',
    exhibits: [
      {
        id: 'plan',
        kind: 'code',
        language: 'plaintext',
        title: 'EXPLAIN (ANALYZE, BUFFERS)',
        code: code`
          Index Only Scan using order_item_order_idx on order_item  (cost=0.56..3920.15 rows=3100 width=16) (actual time=0.052..96.411 rows=3104 loops=1)
            Index Cond: ((order_id >= 5000000) AND (order_id <= 5001000))
            Heap Fetches: 3104
            Buffers: shared hit=1214 read=1904
          Planning Time: 0.190 ms
          Execution Time: 96.902 ms
        `,
      },
      {
        id: 'vacuum',
        kind: 'code',
        language: 'plaintext',
        title: 'Autovacuum log entry for order_item, 09:41 UTC (excerpt)',
        code: code`
          automatic vacuum of table "shop.public.order_item": index scans: 0
          pages: 0 removed, 412000 remain, 98200 scanned (23.83% of total)
          tuples: 0 removed, 18200000 remain, 3400000 are dead but not yet removable
          removable cutoff: 91823011, which was 5100420 XIDs old when operation ended
        `,
      },
      {
        id: 'activity',
        kind: 'table',
        title: 'pg_stat_activity, sessions with an old snapshot (selected columns)',
        columns: ['pid', 'application_name', 'state', 'xact_start', 'backend_xid', 'backend_xmin'],
        rows: [[18422, 'reporting-export', 'idle in transaction', '2026-12-07 03:41:12+00', 'null', 91823011]],
      },
    ],
    options: [
      {
        id: 'old-snapshot',
        text: 'A session idle in a transaction since 03:41 holds back the cleanup horizon, so vacuum cannot remove the dead tuples. End it and set a timeout.',
        rationale:
          'Correct. Because of the horizon (xmin 91823011), vacuum cannot remove the 3.4 million dead tuples or mark their pages all-visible. End or fix that session, and set `idle_in_transaction_session_timeout` so that it cannot recur. The vacuum\'s "removable cutoff" of 91823011 equals the `backend_xmin` of pid 18422, and 3,400,000 tuples are "dead but not yet removable". Pages with such tuples are not all-visible, so the index-only scan fetches the heap for all 3,104 rows.',
      },
      {
        id: 'tune-autovacuum',
        text: 'Autovacuum does not run often enough to keep up with the updates. Lower `autovacuum_vacuum_scale_factor` for `order_item` so that it vacuums sooner.',
        rationale:
          'It ran at 09:41, nine minutes ago. More frequent runs would find the same dead tuples still not removable, because the horizon is held by the old snapshot; extra vacuum work only adds load.',
      },
      {
        id: 'include-columns',
        text: 'The index does not cover the query, so every row needs a visit to the table. Add the missing columns to the index with `INCLUDE`.',
        rationale:
          'The planner chose an `Index Only Scan`, so the index holds every column the query needs. The heap visits are for visibility checks, not for missing columns.',
      },
      {
        id: 'reindex',
        text: 'The index entries point at dead row versions, so each lookup visits the heap. Rebuild the index with `REINDEX INDEX CONCURRENTLY`.',
        rationale:
          'A rebuilt index would point at the same heap pages, and their visibility map bits would remain unset while the old snapshot exists. The new index would show the same `Heap Fetches`.',
      },
      {
        id: 'vacuum-full',
        text: 'Run `VACUUM FULL order_item` to rewrite the table without dead tuples and reset the visibility information of its pages.',
        rationale:
          'The tuples are not removable because an old snapshot may still need them, and `VACUUM FULL` is bound by the same horizon. It also takes an `ACCESS EXCLUSIVE` lock on a busy table for the duration of the rewrite.',
      },
    ],
    answer: 'old-snapshot',
    explanation:
      'An index-only scan can skip the heap only for pages that the visibility map marks **all-visible**, and only vacuum sets that bit. In the plan every row needs a visit (`Heap Fetches: 3104` for 3,104 rows), so the pages involved are not all-visible. The buffer count fits: about 3,100 distinct heap pages plus 14 index pages.\n\nThe vacuum entry explains why vacuum is not fixing it. It ran 9 minutes ago, yet **3,400,000 tuples are "dead but not yet removable"**. A dead tuple is removable only when no transaction could still need to see it, and the horizon is the oldest snapshot in the system. The line "removable cutoff: 91823011, which was 5,100,420 XIDs old" says that the horizon is more than five million transactions behind. In `pg_stat_activity`, pid 18422 has `backend_xmin = 91823011`, so it is the session that holds the horizon back: it has been `idle in transaction` since 03:41, about six hours.\n\nThe cure is to end the long transaction (and fix the reporting job to commit or use a fresh snapshot per batch). Until then, tuning autovacuum cannot work. Afterwards the next vacuum can remove the dead tuples and set the all-visible bits, and `Heap Fetches` falls. The same old snapshot also causes table and index bloat, so the damage goes beyond this query. Guard against recurrence with `idle_in_transaction_session_timeout` and monitoring of the oldest `xact_start` and `backend_xmin`.',
    productionImplications:
      'A forgotten transaction is one of the most expensive mistakes on a PostgreSQL system: it bloats every table that is updated, slows index-only scans, delays freezing, and in extreme cases moves the database towards transaction ID wraparound. Alert on the age of the oldest transaction and of `backend_xmin` in `pg_stat_activity`, as well as on replication slots and prepared transactions that can hold the horizon too (`pg_replication_slots.xmin`, `pg_prepared_xacts`). Set `idle_in_transaction_session_timeout` and `transaction_timeout` (PostgreSQL 17 and later) for application roles, and make sure pooled connections never remain in a transaction after the request.',
    misconceptions: [
      {
        claim: 'If autovacuum has run recently, the visibility map is up to date.',
        correction:
          'Vacuum can mark a page all-visible only if all its tuples are visible to every transaction. Tuples that are dead but not yet removable keep their pages out.',
      },
      {
        claim: 'Idle sessions are harmless because they use no CPU.',
        correction:
          'An idle session inside a transaction keeps its snapshot and so holds the cleanup horizon back for the whole database.',
      },
    ],
    modelAnswer:
      'The plan shows an index-only scan with a heap fetch for every row, so the pages are not all-visible. The vacuum log says it ran nine minutes ago but 3.4 million tuples are dead but not yet removable, with a removable cutoff of 91823011. That is the backend_xmin of pid 18422, a reporting export that has been idle in transaction since 03:41. So the old snapshot pins the horizon, and tuning autovacuum cannot help. I would end that session, fix the job so it commits, and set idle_in_transaction_session_timeout and alerts on the oldest xmin. Then a normal vacuum will set the visibility bits and the heap fetches go away.',
    followUps: [
      {
        prompt: 'The idle session is gone but `n_dead_tup` is still high and the cutoff is still old. Which other things can hold the horizon back?',
        difficulty: 'advanced',
        keyPoints: [
          'Replication slots with an old `xmin` or `catalog_xmin`, including logical slots with a stalled consumer',
          'Prepared transactions left behind (`pg_prepared_xacts`)',
          '`hot_standby_feedback` from a standby with a long-running query',
        ],
      },
      {
        prompt: 'The query is on the critical path now and you cannot kill the session for an hour. What can you do for the query?',
        difficulty: 'expert',
        keyPoints: [
          'Accept the heap fetches and make the heap access cheap: fewer pages through a better clustered access path, or more cache for the hot range',
          'A manual `VACUUM` would not remove the tuples while the horizon is held, so it does not help',
          'Ask the owner of the session to commit, or terminate it with `pg_terminate_backend` once the impact is understood',
        ],
      },
    ],
    prerequisites: ['Visibility map and index-only scans', 'MVCC cleanup horizon', 'Reading VACUUM output'],
    versions: [
      {
        tech: 'PostgreSQL',
        range: '16 to 18',
        note: 'The `removable cutoff` line in vacuum output exists since PostgreSQL 15. `transaction_timeout` was added in PostgreSQL 17.',
      },
    ],
    references: [
      {
        title: 'PostgreSQL 16 documentation: Routine Vacuuming',
        url: 'https://www.postgresql.org/docs/16/routine-vacuuming.html',
        kind: 'official',
      },
      {
        title: 'PostgreSQL 16 documentation: Index-Only Scans and Covering Indexes',
        url: 'https://www.postgresql.org/docs/16/indexes-index-only-scans.html',
        kind: 'official',
      },
      {
        title: 'PostgreSQL 16 documentation: The Statistics Collector, pg_stat_activity',
        url: 'https://www.postgresql.org/docs/16/monitoring-stats.html#MONITORING-PG-STAT-ACTIVITY-VIEW',
        kind: 'official',
      },
    ],
    hints: ['Find the number in the vacuum output that also appears in another exhibit.', 'What does "dead but not yet removable" depend on?'],
    estimatedSeconds: 180,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
])
