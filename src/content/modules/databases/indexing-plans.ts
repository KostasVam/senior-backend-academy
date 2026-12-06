import { code, defineQuestions } from '@/content/define'

export default defineQuestions('databases', 'indexing-plans', [
  {
    id: 'databases-plans-001',
    tags: ['explain-analyze', 'expression-index', 'sequential-scan', 'postgresql'],
    difficulty: 'intermediate',
    format: 'execution-plan',
    interaction: 'single',
    title: 'A lookup that ignores the index on its column',
    prompt:
      'The `customer` table has 2.4 million rows and a B-tree index `customer_email_idx` on `(email)`. The login query below takes about 400 ms. Statistics are up to date.\n\nWhich change addresses the cause shown in the plan?',
    exhibits: [
      {
        id: 'query',
        kind: 'code',
        language: 'sql',
        title: 'Query',
        code: code`
          SELECT id, password_hash
          FROM customer
          WHERE lower(email) = lower($1);
        `,
      },
      {
        id: 'plan',
        kind: 'code',
        language: 'plaintext',
        title: 'EXPLAIN (ANALYZE, BUFFERS)',
        code: code`
          Gather  (cost=1000.00..41817.43 rows=12000 width=73) (actual time=212.4..398.7 rows=1 loops=1)
            Workers Planned: 2
            Workers Launched: 2
            Buffers: shared hit=1204 read=25263
            ->  Parallel Seq Scan on customer  (cost=0.00..39617.43 rows=5000 width=73) (actual time=310.2..391.5 rows=0 loops=3)
                  Filter: (lower((email)::text) = 'ana.petrou@example.com'::text)
                  Rows Removed by Filter: 800000
          Planning Time: 0.11 ms
          Execution Time: 398.9 ms
        `,
      },
    ],
    options: [
      {
        id: 'expr-index',
        text: 'Create an index on the expression: `CREATE INDEX ON customer (lower(email))`.',
        rationale:
          'Correct. The predicate is on `lower(email)`, not on `email`, so the existing index cannot be used. An expression index stores the computed value and makes the predicate indexable. It also gives the planner statistics for the expression, fixing the 12,000-row estimate.',
      },
      {
        id: 'analyze',
        text: 'Run `ANALYZE customer` so the planner stops preferring the sequential scan.',
        rationale:
          'Statistics are stated to be current, and no statistics can make `customer_email_idx` applicable: the index is ordered by `email`, while the filter compares `lower(email)`.',
      },
      {
        id: 'disable-seqscan',
        text: 'Set `enable_seqscan = off` for this query.',
        rationale:
          'The planner did not choose badly among usable options; there is no usable index for this predicate. Disabling sequential scans cannot create one, and it is a diagnostic setting, not a fix.',
      },
      {
        id: 'workers',
        text: 'Increase `max_parallel_workers_per_gather` so the scan finishes faster.',
        rationale:
          'More workers divide the same 26,000-page scan among more processes. That costs more CPU and I/O per login and still reads the whole table to return one row.',
      },
      {
        id: 'hash-index',
        text: 'Replace the B-tree with a hash index on `(email)`.',
        rationale:
          'A hash index on `email` has the same limitation: it is keyed by the raw column value, not by `lower(email)`.',
      },
    ],
    answer: 'expr-index',
    explanation:
      'Read the plan from the innermost node:\n\n- **Parallel Seq Scan** with **Rows Removed by Filter: 800000** per process (three processes, so the whole 2.4 million rows) to return **1** row. That ratio is the signature of a missing or unusable index.\n- The **Filter** line shows what was really compared: `lower(email)`. A B-tree on `email` is ordered by the raw value and cannot answer an equality on a function of it.\n- The estimate of 12,000 rows against 1 actual shows that the planner has no statistics for the expression and falls back to a default selectivity of 0.5%.\n\nAn expression index on `lower(email)` fixes both the access path and the estimate. Alternatives with the same effect: store a normalised email column and index that, or use the `citext` type.',
    productionImplications:
      'Wrapping an indexed column in a function, a cast or arithmetic is one of the most common reasons for an unexpected sequential scan, and ORMs and query builders add such wrappers silently (case-insensitive comparisons, implicit casts between `varchar` and `numeric`, `date(created_at)`). The query works in development and degrades linearly with table size. Decide on a normal form at write time where you can, and enforce uniqueness on the same expression (`CREATE UNIQUE INDEX ... (lower(email))`), otherwise two accounts differing only in case can exist.',
    misconceptions: [
      {
        claim: 'An index on a column is used for any predicate that mentions the column.',
        correction: 'The predicate must match the indexed expression and operator class. `lower(email) = ...`, `email::text LIKE \'%x\'` and `email || \'\' = ...` are not answered by a plain B-tree on `email`.',
      },
      {
        claim: 'A sequential scan in a plan means statistics are stale.',
        correction: 'Stale statistics cause bad choices between available paths. Here no index path exists for the predicate at all.',
      },
    ],
    modelAnswer:
      'The plan shows a parallel sequential scan that discards eight hundred thousand rows per worker to return one, and the filter line shows the comparison is on lower of email. The index is on the raw email, so it cannot serve that predicate. I would create an expression index on lower of email, which also gives the planner statistics for the expression, since it currently estimates twelve thousand rows. Longer term I would normalise the email at write time or use a case-insensitive type, and make the uniqueness constraint use the same expression.',
    followUps: [
      {
        prompt: 'After creating the index, how do you confirm that it is used and that it helped?',
        difficulty: 'intermediate',
        keyPoints: [
          'Re-run EXPLAIN (ANALYZE, BUFFERS) and expect an Index Scan with a handful of buffer hits',
          'Row estimate should be close to 1 once ANALYZE has gathered expression statistics',
          'Check pg_stat_user_indexes.idx_scan in production over time',
          'Build it with CREATE INDEX CONCURRENTLY to avoid blocking writes',
        ],
      },
      {
        prompt: 'When would PostgreSQL still choose a sequential scan even though a matching index exists?',
        difficulty: 'advanced',
        keyPoints: [
          'Low selectivity: the predicate matches a large share of the table',
          'Small tables where the whole relation fits in a few pages',
          'Poor correlation between index order and heap order making random I/O costly (cost settings such as random_page_cost matter)',
          'Type or collation mismatch that prevents the operator from using the index',
        ],
      },
    ],
    prerequisites: ['B-tree indexes', 'Reading EXPLAIN output'],
    versions: [{ tech: 'PostgreSQL', range: '12 to 17' }],
    references: [
      { title: 'PostgreSQL documentation: Indexes on Expressions', url: 'https://www.postgresql.org/docs/current/indexes-expressional.html', kind: 'official' },
      { title: 'PostgreSQL documentation: Using EXPLAIN', url: 'https://www.postgresql.org/docs/current/using-explain.html', kind: 'official' },
    ],
    hints: ['Compare the expression in the Filter line with the definition of the index.'],
    estimatedSeconds: 120,
    review: { status: 'verified', method: 'docs', on: '2026-12-06' },
  },
  {
    id: 'databases-plans-002',
    tags: ['composite-index', 'column-order', 'explain-analyze', 'btree', 'postgresql'],
    difficulty: 'intermediate',
    format: 'execution-plan',
    interaction: 'single',
    title: 'A two-column index scan that reads far more pages than it returns rows',
    prompt:
      'PostgreSQL 16. The `invoice` table has 60 million rows for about 2,000 tenants. Its only secondary index is `invoice_created_tenant_idx` on `(created_at, tenant_id)`. About 5.2 million invoices, across all tenants, were created since 1 November. Statistics are up to date and all pages are cached.\n\nThe query below returns 1,840 rows but takes more than 300 ms. Which change removes most of the work shown in the plan?',
    exhibits: [
      {
        id: 'query',
        kind: 'code',
        language: 'sql',
        title: 'Query',
        code: code`
          SELECT id, total_cents, created_at
          FROM invoice
          WHERE tenant_id = 77
            AND created_at >= '2026-11-01';
        `,
      },
      {
        id: 'plan',
        kind: 'code',
        language: 'plaintext',
        title: 'EXPLAIN (ANALYZE, BUFFERS)',
        code: code`
          Index Scan using invoice_created_tenant_idx on invoice  (cost=0.56..131842.70 rows=1790 width=24) (actual time=0.412..326.118 rows=1840 loops=1)
            Index Cond: ((created_at >= '2026-11-01 00:00:00+00'::timestamp with time zone) AND (tenant_id = 77))
            Buffers: shared hit=21634
          Planning Time: 0.142 ms
          Execution Time: 326.402 ms
        `,
      },
    ],
    options: [
      {
        id: 'swap-order',
        text: 'Create an index on `(tenant_id, created_at)`.',
        rationale:
          'Correct. With the equality column first, all entries for tenant 77 are adjacent and sorted by date, so the scan descends to the first matching entry and reads only the roughly 1,840 entries it needs: a handful of index pages instead of about 20,000.',
      },
      {
        id: 'include',
        text: 'Create an index on `(created_at) INCLUDE (tenant_id)`.',
        rationale:
          'The index would still be ordered by `created_at` only, so the scan would still walk every entry since 1 November for all tenants. An included column cannot narrow the scanned range; it only avoids heap visits.',
      },
      {
        id: 'analyze',
        text: 'Run `ANALYZE invoice` so that the planner picks a better access path.',
        rationale:
          'The estimate (1,790 rows) is already within 3% of the actual count (1,840). The planner is not misinformed; it has no better index to choose.',
      },
      {
        id: 'work-mem',
        text: 'Increase `work_mem` for this session.',
        rationale:
          '`work_mem` bounds the memory of sorts, hashes and bitmaps. The plan has none of these nodes, and the time goes into reading index pages.',
      },
      {
        id: 'upper-bound',
        text: 'Add an upper bound: `AND created_at < now()`.',
        rationale:
          'No invoices are dated in the future, so the scanned range stays the same 5.2 million entries. The problem is that the range is bounded by date only, not that it is open-ended.',
      },
    ],
    answer: 'swap-order',
    explanation:
      'Both predicates appear under **Index Cond**, which makes the plan look ideal. The buffer count gives it away: 21,634 pages for 1,840 rows.\n\nA B-tree on `(created_at, tenant_id)` is sorted by date first. Entries for tenant 77 are scattered through the whole date range, so PostgreSQL has to start at the first entry with `created_at >= 2026-11-01` and read **every** entry up to the end of the index: 5.2 million entries, around 20,000 leaf pages. The `tenant_id = 77` condition is checked on each entry inside the index, which avoids heap visits for other tenants but does not shorten the walk.\n\nThe documented rule: equality conditions on leading columns, plus an inequality on the first column that has no equality condition, limit the portion of the index that is scanned. Conditions on columns further right are only filters within that portion.\n\nSo the usual column order is **equality columns first, then the range or sort column**. On `(tenant_id, created_at)` the scan descends to (77, 2026-11-01) and reads about 1,840 adjacent entries.\n\nNote that PostgreSQL does not print a "rows removed" line for entries rejected inside the index, so `BUFFERS` is the way to see this.',
    productionImplications:
      'This plan passes a review that only checks "is it an index scan?". It also degrades silently: the cost grows with total volume in the date range across all tenants, not with the tenant\'s own data, so it gets slower as the business grows even for small tenants. In multi-tenant schemas, put the tenant key first in nearly every composite index. Always request `BUFFERS` with `EXPLAIN ANALYZE` and compare pages touched with rows returned. Build the replacement with `CREATE INDEX CONCURRENTLY`, confirm the new plan, then drop the old index, since each extra index slows down writes.',
    misconceptions: [
      {
        claim: 'If every predicate is listed under Index Cond, the index is being used as well as it can be.',
        correction:
          'Index Cond lists everything the index can evaluate. Only the leading equality columns and the first range column decide how much of the index is read.',
      },
      {
        claim: 'Put the most selective column first in a composite index.',
        correction:
          'Selectivity is secondary. What matters is the kind of predicate: columns compared with equality go first, the range or ORDER BY column after them.',
      },
    ],
    modelAnswer:
      'The plan looks fine at first because both conditions are in the index condition, but it touched about twenty-one thousand buffers to return eighteen hundred rows. The index is ordered by created at first, so the scan has to walk every entry since the first of November for all tenants, around five million of them, and check the tenant on each one. Only leading equality columns and the first range column bound an index scan. I would create the index as tenant id then created at, so the entries for one tenant are contiguous and ordered by date, build it concurrently, verify with explain analyze buffers, and drop the old one if nothing else needs it.',
    followUps: [
      {
        prompt: 'The same table is also queried by `created_at` range alone for a nightly export. Does `(tenant_id, created_at)` serve that query?',
        difficulty: 'intermediate',
        keyPoints: [
          'Up to PostgreSQL 17 a predicate on the second column alone cannot bound the scan; the whole index would be read, so the planner normally prefers another path',
          'PostgreSQL 18 can use a skip scan over the leading column, which pays off only when that column has few distinct values',
          'A nightly export of a large range may be best served by a sequential scan or by partitioning on date',
          'Keep a separate index on created_at only if a selective query needs it',
        ],
      },
      {
        prompt: 'The query becomes `WHERE tenant_id = 77 AND status = \'OPEN\' ORDER BY created_at DESC LIMIT 20`. What index do you propose and why?',
        difficulty: 'advanced',
        keyPoints: [
          'Equality columns first, then the sort column: (tenant_id, status, created_at)',
          'The index returns rows already ordered, so the plan needs no sort and stops after 20 entries',
          'A backward index scan serves DESC without a DESC index',
          'If only a few statuses are queried, a partial index WHERE status = \'OPEN\' on (tenant_id, created_at) is smaller',
        ],
      },
    ],
    prerequisites: ['B-tree structure', 'Reading EXPLAIN output'],
    versions: [
      { tech: 'PostgreSQL', range: '12 to 17', note: 'PostgreSQL 18 adds B-tree skip scan and changes the EXPLAIN output for index scans; the column-order rule for bounding a scan is unchanged.' },
    ],
    references: [
      { title: 'PostgreSQL 17 documentation: Multicolumn Indexes', url: 'https://www.postgresql.org/docs/17/indexes-multicolumn.html', kind: 'official' },
      { title: 'PostgreSQL documentation: Using EXPLAIN', url: 'https://www.postgresql.org/docs/current/using-explain.html', kind: 'official' },
    ],
    hints: ['Compare the number of buffers with the number of rows returned.', 'In which order are the entries of this index sorted?'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'databases-plans-003',
    tags: ['row-estimates', 'nested-loop', 'extended-statistics', 'explain-analyze', 'join-algorithms', 'postgresql'],
    difficulty: 'expert',
    format: 'execution-plan',
    interaction: 'multi',
    title: 'A nested loop join that runs for almost five seconds',
    prompt:
      'PostgreSQL 16, parallel query disabled. `shipment` has 4 million rows and `shipment_event` has 24 million. About 5% of shipments have `carrier = \'NORDPOST\'` and about 4% have `service_level = \'NP-EXPRESS\'`, a service level that only NORDPOST offers. `ANALYZE` has just been run on both tables.\n\nWhich statements are supported by the plan? Select all that apply.',
    exhibits: [
      {
        id: 'query',
        kind: 'code',
        language: 'sql',
        title: 'Query',
        code: code`
          SELECT s.id, s.tracking_code, e.event_type, e.occurred_at
          FROM shipment s
          JOIN shipment_event e ON e.shipment_id = s.id
          WHERE s.carrier = 'NORDPOST'
            AND s.service_level = 'NP-EXPRESS';
        `,
      },
      {
        id: 'plan',
        kind: 'code',
        language: 'plaintext',
        title: 'EXPLAIN ANALYZE',
        code: code`
          Nested Loop  (cost=0.56..180094.00 rows=48000 width=45) (actual time=0.058..4731.662 rows=961482 loops=1)
            ->  Seq Scan on shipment s  (cost=0.00..108334.00 rows=8000 width=21) (actual time=0.024..447.318 rows=160247 loops=1)
                  Filter: ((carrier = 'NORDPOST'::text) AND (service_level = 'NP-EXPRESS'::text))
                  Rows Removed by Filter: 3839753
            ->  Index Scan using shipment_event_shipment_id_idx on shipment_event e  (cost=0.56..8.91 rows=6 width=32) (actual time=0.021..0.026 rows=6 loops=160247)
                  Index Cond: (shipment_id = s.id)
          Planning Time: 0.284 ms
          Execution Time: 4790.215 ms
        `,
      },
    ],
    options: [
      {
        id: 'underestimate',
        text: 'The planner expected about 8,000 rows from `shipment` and got about 160,000, so the inner side of the nested loop ran 20 times more often than the plan was costed for.',
        rationale:
          'Correct. `rows=8000` against `rows=160247` on the sequential scan. A nested loop\'s cost is proportional to the number of outer rows, so the choice was made on a figure that was 20 times too low.',
      },
      {
        id: 'loops',
        text: 'The inner index scan accounts for most of the runtime: its time of about 0.026 ms is per loop and has to be multiplied by 160,247 loops.',
        rationale:
          'Correct. Actual time and rows of a node are averages per loop. 0.026 ms times 160,247 is about 4.2 seconds of the 4.7 second total.',
      },
      {
        id: 'inner-estimate',
        text: 'The estimate for the inner index scan is badly wrong: it predicted 6 rows and the join produced 961,482.',
        rationale:
          'Wrong. The inner estimate is per loop and matches exactly: 6 estimated, 6 actual. 961,482 is 160,247 loops times 6 rows. The error is in the outer row count.',
      },
      {
        id: 'correlation',
        text: 'The figure of 8,000 is what multiplying the two single-column selectivities gives. Extended statistics on `(carrier, service_level)` would let the planner see that the columns are dependent.',
        rationale:
          'Correct. 4,000,000 times 0.05 times 0.04 is 8,000. Because `NP-EXPRESS` implies `NORDPOST`, the true selectivity is 4%, which is 160,000 rows. `CREATE STATISTICS ... (dependencies) ON carrier, service_level FROM shipment` followed by `ANALYZE` captures this.',
      },
      {
        id: 'seq-scan',
        text: 'Most of the time is spent in the sequential scan that discards 3.8 million rows, so an index on `shipment (carrier, service_level)` would remove most of the runtime.',
        rationale:
          'Wrong. The sequential scan finishes in about 447 ms, less than a tenth of the total. An index there would save part of that and would not correct the row estimate that led to the nested loop.',
      },
      {
        id: 'stats-target',
        text: 'Raising the per-column statistics target for `carrier` and `service_level` and running `ANALYZE` again would correct the 8,000-row estimate.',
        rationale:
          'Wrong. The single-column statistics are already accurate (5% and 4%). The error comes from combining them as if they were independent, and no amount of per-column detail records the relationship between two columns.',
      },
    ],
    answer: ['underestimate', 'loops', 'correlation'],
    explanation:
      'Three reading rules explain this plan.\n\n**Compare estimated and actual rows node by node, from the leaves up.** The sequential scan on `shipment` was estimated at 8,000 rows and produced 160,247. Every decision above that node was made with a number 20 times too small.\n\n**Per-loop figures.** For a node executed many times, `actual time` and `rows` are averages per execution. The inner index scan shows 0.026 ms and 6 rows, which looks harmless until multiplied by `loops=160247`: about 4.2 seconds and 961,482 rows. Its estimate (6 rows per loop) was right.\n\n**Where 8,000 comes from.** With only single-column statistics the planner assumes predicates are independent and multiplies their selectivities: 0.05 times 0.04 times 4 million. But `service_level = \'NP-EXPRESS\'` already implies `carrier = \'NORDPOST\'`, so the second predicate removes nothing.\n\nWith 8,000 outer rows, 8,000 index probes are much cheaper than scanning 24 million event rows for a hash join. With 160,000 outer rows the comparison flips, and a hash join (one sequential pass over each table) would normally win.\n\nThe targeted fix is extended statistics:\n\n```sql\nCREATE STATISTICS shipment_carrier_service (dependencies, mcv)\n  ON carrier, service_level FROM shipment;\nANALYZE shipment;\n```\n\nThe planner then knows the functional dependency and estimates about 160,000 rows.',
    productionImplications:
      'Misestimates caused by correlated columns are typical of real schemas: country and currency, product and category, tenant and plan, status and a timestamp being null. The symptom is a query that is fast for some parameter values and slow for others, usually with a nested loop whose outer side is far larger than estimated. Fix the estimate, not the symptom: extended statistics are cheap and local, whereas `SET enable_nestloop = off` or hints change behaviour for every shape of the query. Use `auto_explain` with `log_analyze` on slow statements to capture actual row counts in production, because the plan you get in a console with different parameters may not be the one that hurt.',
    misconceptions: [
      {
        claim: 'The "actual time" on a plan node is the total time spent in that node.',
        correction: 'It is the average per loop. Multiply by `loops` to get the total; the same goes for `rows`.',
      },
      {
        claim: 'If ANALYZE is current, row estimates are accurate.',
        correction:
          'ANALYZE gathers statistics per column by default. Estimates for combined predicates assume independence unless extended statistics exist for those columns.',
      },
      {
        claim: 'A nested loop join in a slow plan means the planner made a bad algorithm choice that should be disabled.',
        correction:
          'A nested loop with an index on the inner side is the best plan for a small outer set. The defect is the wrong row count that made the outer set look small.',
      },
    ],
    modelAnswer:
      'I read it from the leaves. The scan on shipment was estimated at eight thousand rows and returned a hundred and sixty thousand, so everything above it was planned on a number twenty times too low. The inner index scan shows twenty-six microseconds, but that is per loop, and with a hundred and sixty thousand loops it is over four seconds, which is nearly the whole runtime. The eight thousand is five percent times four percent of four million: the planner multiplied the two selectivities as if they were independent, but express implies the carrier, so the real figure is four percent. I would create extended statistics with dependencies on those two columns and analyze. With the right estimate I expect the planner to switch to a hash join on its own.',
    followUps: [
      {
        prompt: 'How do nested loop, hash join and merge join differ in what makes each one the right choice?',
        difficulty: 'advanced',
        keyPoints: [
          'Nested loop: cost is outer rows times one inner lookup; best for a small outer side with an index on the inner join key, and the only option for non-equality join conditions',
          'Hash join: one pass over each input, builds a hash table on the smaller one; best for large unsorted inputs with equality conditions, needs work_mem or spills to disk in batches',
          'Merge join: needs both inputs sorted on the join key; attractive when indexes already provide the order or the output must be sorted anyway',
          'Hash and merge joins have a startup cost, so a nested loop is also preferred under a small LIMIT',
        ],
      },
      {
        prompt: 'Extended statistics exist but one prepared statement still gets the nested loop plan for this carrier. What could explain that?',
        difficulty: 'expert',
        keyPoints: [
          'After five executions PostgreSQL may switch a prepared statement to a generic plan that is costed without the parameter values',
          'A generic plan uses average selectivity, which underestimates a skewed, frequent value',
          'plan_cache_mode = force_custom_plan (PostgreSQL 12+) makes it plan with the actual values each time, at the cost of planning time',
          'Check with EXPLAIN EXECUTE or auto_explain; parameters shown as $1 in the plan indicate a generic plan',
        ],
      },
    ],
    prerequisites: ['Reading EXPLAIN ANALYZE output', 'Join algorithms', 'Selectivity'],
    versions: [
      { tech: 'PostgreSQL', range: '12 to 17', note: 'Functional-dependency statistics exist since 10 and multivariate MCV lists since 12.' },
    ],
    references: [
      { title: 'PostgreSQL documentation: Using EXPLAIN', url: 'https://www.postgresql.org/docs/current/using-explain.html', kind: 'official' },
      { title: 'PostgreSQL documentation: Statistics Used by the Planner, Extended Statistics', url: 'https://www.postgresql.org/docs/current/planner-stats.html', kind: 'official' },
      { title: 'PostgreSQL documentation: CREATE STATISTICS', url: 'https://www.postgresql.org/docs/current/sql-createstatistics.html', kind: 'official' },
    ],
    hints: ['For each node, put the estimated and the actual row count side by side.', 'What does `loops=160247` do to the time shown on that node?'],
    estimatedSeconds: 180,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
])
